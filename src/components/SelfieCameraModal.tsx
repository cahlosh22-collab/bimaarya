import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, MapPin, RefreshCw, Upload, X } from 'lucide-react';
import { formatDateDDMMMYYYY, formatTimeHHMM, getTodayDateKey } from '../utils/format';

interface SelfieCameraModalProps {
  mode: 'check-in' | 'check-out';
  onClose: () => void;
  onSubmit: (payload: {
    selfieDataUrl: string;
    lat: number | null;
    lng: number | null;
    accuracy: number | null;
    locationLabel: string;
  }) => Promise<void>;
}

export const SelfieCameraModal: React.FC<SelfieCameraModalProps> = ({
  mode,
  onClose,
  onSubmit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  const [gpsState, setGpsState] = useState<'locating' | 'ready' | 'error'>('locating');
  const [coords, setCoords] = useState<{
    lat: number | null;
    lng: number | null;
    accuracy: number | null;
    label: string;
  }>({
    lat: null,
    lng: null,
    accuracy: null,
    label: 'Mengambil koordinat GPS...',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date().toISOString());

  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date().toISOString()), 1000);
    return () => clearInterval(timer);
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraState('loading');
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError('Perangkat atau browser tidak mendukung akses kamera langsung.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraState('ready');
    } catch {
      setCameraState('error');
      setCameraError('Izin kamera ditolak atau kamera sedang tidak tersedia. Anda dapat mengaktifkan izin kamera atau mengunggah foto kamera perangkat.');
    }
  }, [stopStream]);

  const locateGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsState('error');
      setCoords({
        lat: null,
        lng: null,
        accuracy: null,
        label: 'Browser tidak mendukung GPS',
      });
      return;
    }
    setGpsState('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy);
        setCoords({
          lat,
          lng,
          accuracy,
          label: `${lat.toFixed(5)}, ${lng.toFixed(5)} (±${accuracy}m)`,
        });
        setGpsState('ready');
      },
      () => {
        setGpsState('error');
        setCoords({
          lat: null,
          lng: null,
          accuracy: null,
          label: 'Lokasi GPS tidak diizinkan oleh perangkat',
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }, []);

  useEffect(() => {
    startCamera();
    locateGps();
    return () => stopStream();
  }, [startCamera, locateGps, stopStream]);

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const size = 260;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vw = video.videoWidth || size;
    const vh = video.videoHeight || size;
    const minSide = Math.min(vw, vh);
    const sx = (vw - minSide) / 2;
    const sy = (vh - minSide) / 2;

    // Mirror selfie horizontally so it feels natural
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, minSide, minSide, 0, 0, size, size);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    setCapturedImage(dataUrl);
    stopStream();
  };

  const handleFileFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 260;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setCapturedImage(canvas.toDataURL('image/jpeg', 0.62));
        stopStream();
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setSubmitError(null);
    startCamera();
  };

  const handleConfirmSubmit = async () => {
    if (!capturedImage) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit({
        selfieDataUrl: capturedImage,
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        locationLabel: coords.label,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengirim presensi.');
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === 'check-in' ? 'Check-In Selfie' : 'Check-Out Selfie';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              {formatDateDDMMMYYYY(getTodayDateKey())} · {formatTimeHHMM(nowClock)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Tutup kamera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Camera / Preview Viewport */}
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
            {capturedImage ? (
              <img
                src={capturedImage}
                alt="Pratinjau foto selfie presensi"
                className="h-full w-full object-cover"
              />
            ) : cameraState === 'error' ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                <Camera className="h-10 w-10 text-slate-400" />
                <p className="text-sm text-slate-200">{cameraError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-600"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Coba Kamera Lagi
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Upload className="h-4 w-4" />
                    Ambil dari Perangkat
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleFileFallback}
                  className="hidden"
                />
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full -scale-x-100 object-cover"
                />
                {cameraState === 'loading' && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-sm text-white">
                    Menyiapkan kamera depan...
                  </div>
                )}
              </>
            )}

            {/* Overlay timestamp & GPS watermark strip */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent px-4 pb-3 pt-8 text-white">
              <p className="font-mono text-xs font-semibold tabular-nums">
                {formatDateDDMMMYYYY(getTodayDateKey())} · {formatTimeHHMM(nowClock)}
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-300 tabular-nums">
                {coords.label}
              </p>
            </div>
          </div>

          {/* GPS Status Row */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <MapPin
                className={`h-4 w-4 shrink-0 ${
                  gpsState === 'ready'
                    ? 'text-emerald-600'
                    : gpsState === 'error'
                      ? 'text-amber-600'
                      : 'text-slate-400'
                }`}
              />
              <span className="truncate font-mono text-xs text-slate-700 tabular-nums">
                {coords.label}
              </span>
            </div>
            <button
              type="button"
              onClick={locateGps}
              className="shrink-0 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Segarkan GPS
            </button>
          </div>

          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {submitError}
            </div>
          )}

          {/* Action Buttons */}
          {!capturedImage ? (
            <button
              type="button"
              disabled={cameraState !== 'ready'}
              onClick={handleCapturePhoto}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
            >
              <Camera className="h-5 w-5" />
              <span>Ambil Foto Selfie</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRetake}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Foto Ulang</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Menyimpan...'
                    : mode === 'check-in'
                      ? 'Kirim Check-In'
                      : 'Kirim Check-Out'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
