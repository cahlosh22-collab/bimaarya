import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Employee } from '../types';
import { hashPinClient } from '../lib/hrmStore';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  workspaceLoading: boolean;
  workspaceError?: string | null;
  employees: Employee[];
  onGoogleSignIn: () => Promise<FirebaseUser | null>;
  onGoogleSignOut: () => Promise<void>;
  onRetryWorkspace?: () => void;
  onSelectUser: (user: Employee) => void;
}

type PendingIntent = 'employee' | 'manager' | 'form' | null;

function extractFirebaseAuthCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\((auth\/[a-z-]+)\)/);
  return match ? match[1] : '';
}

export const LoginView: React.FC<LoginViewProps> = ({
  firebaseUser,
  authLoading,
  workspaceLoading,
  workspaceError,
  employees,
  onGoogleSignIn,
  onGoogleSignOut,
  onRetryWorkspace,
  onSelectUser,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState<'google' | 'form' | 'employee' | 'manager' | null>(null);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent>(null);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const authSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  const handleAuthError = useCallback((err: unknown, fallbackMessage: string) => {
    const code = extractFirebaseAuthCode(err);
    const host = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/unauthorized-domain') {
      setUnauthorizedDomain(host || 'domain-ini');
      setError(
        `Domain "${host}" belum terdaftar di daftar Authorized Domains Firebase Authentication untuk proyek "${firebaseConfig.projectId}".`,
      );
      return;
    }

    setUnauthorizedDomain(null);
    if (code === 'auth/popup-blocked') {
      setError('Popup Login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.');
      return;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      setError('Login Google dibatalkan sebelum selesai. Silakan coba lagi.');
      return;
    }
    if (code === 'auth/network-request-failed') {
      setError('Koneksi jaringan ke Firebase terputus. Periksa internet Anda lalu coba lagi.');
      return;
    }
    if (code === 'auth/operation-not-allowed') {
      setError('Metode Login Google belum aktif di proyek Firebase Authentication ini.');
      return;
    }
    if (code === 'auth/internal-error') {
      setError('Terjadi kendala sementara pada popup Google Login. Muat ulang halaman lalu coba lagi.');
      return;
    }
    setError(err instanceof Error ? err.message : fallbackMessage);
  }, []);

  const executeFormLogin = useCallback(async () => {
    const norm = identifier.trim().toLowerCase();
    const pinHash = await hashPinClient(pin);
    const matched = employees.find(
      (emp) =>
        (emp.email.toLowerCase() === norm || emp.employeeCode.toLowerCase() === norm) &&
        emp.pinHash === pinHash,
    );

    if (!matched) {
      setError('Email / ID Karyawan atau PIN tidak sesuai.');
      return;
    }
    if (matched.status !== 'active') {
      setError('Akun karyawan berstatus nonaktif. Hubungi Manajer HR.');
      return;
    }
    onSelectUser(matched);
  }, [employees, identifier, onSelectUser, pin]);

  const executeDemoLogin = useCallback(
    (role: 'employee' | 'manager') => {
      const targetCode = role === 'manager' ? 'MGR-001' : 'EMP-001';
      const found =
        employees.find((e) => e.employeeCode === targetCode && e.status === 'active') ||
        employees.find((e) => e.role === role && e.status === 'active');

      if (!found) {
        setError('Akun demo tidak ditemukan di workspace ini. Klik "Coba Muat Ulang Data Cloud" atau periksa data karyawan.');
        return;
      }
      onSelectUser(found);
    },
    [employees, onSelectUser],
  );

  // Automatically continue pending login action once Google Auth + Firestore employees finish loading
  useEffect(() => {
    if (!pendingIntent || !firebaseUser || workspaceLoading || employees.length === 0) {
      return;
    }

    const intent = pendingIntent;
    setPendingIntent(null);
    setBusy(null);

    if (intent === 'employee' || intent === 'manager') {
      executeDemoLogin(intent);
    } else if (intent === 'form') {
      void executeFormLogin();
    }
  }, [pendingIntent, firebaseUser, workspaceLoading, employees.length, executeDemoLogin, executeFormLogin]);

  const handleGoogleConnect = async () => {
    setError(null);
    setUnauthorizedDomain(null);
    setBusy('google');
    try {
      await onGoogleSignIn();
    } catch (err) {
      handleAuthError(err, 'Gagal menghubungkan akun Google.');
    } finally {
      setBusy(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnauthorizedDomain(null);
    setBusy('form');
    try {
      if (!firebaseUser) {
        setPendingIntent('form');
        await onGoogleSignIn();
        return;
      }
      if (employees.length === 0) {
        setPendingIntent('form');
        onRetryWorkspace?.();
        return;
      }
      await executeFormLogin();
    } catch (err) {
      setPendingIntent(null);
      handleAuthError(err, 'Gagal masuk ke akun.');
    } finally {
      setBusy(null);
    }
  };

  const handleDemoLogin = async (role: 'employee' | 'manager') => {
    setError(null);
    setUnauthorizedDomain(null);
    setBusy(role);
    try {
      if (!firebaseUser) {
        setPendingIntent(role);
        await onGoogleSignIn();
        return;
      }
      if (employees.length === 0) {
        setPendingIntent(role);
        onRetryWorkspace?.();
        return;
      }
      executeDemoLogin(role);
    } catch (err) {
      setPendingIntent(null);
      handleAuthError(err, 'Gagal masuk dengan akun demo.');
    } finally {
      setBusy(null);
    }
  };

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const displayError = error || workspaceError;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-8 px-4 py-5 lg:grid-cols-12 lg:px-8 lg:py-6">
        {/* Left Column: Employee-first PWA & HRM Summary */}
        <div className="space-y-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <UserCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">SinarKerja HRM</h1>
                <p className="text-xs text-slate-500">Mobile PWA Karyawan · Backoffice Manajemen</p>
              </div>
            </div>
            <PWAInstallButton variant="subtle" />
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Presensi selfie GPS dan payroll harian dalam satu database cloud.
            </h2>
            <p className="max-w-xl text-base leading-relaxed text-slate-600">
              Aplikasi Mobile PWA karyawan untuk Check-In dan Check-Out foto selfie, terhubung secara real-time melalui Cloud Firestore ke panel Backoffice manajemen untuk kelola karyawan, cuti, jam kerja, serta gaji harian Rp 100.000/hari.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <Camera className="h-5 w-5 text-emerald-600" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Check-In Selfie</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Kamera langsung dengan stempel waktu dan koordinat GPS akurat.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Firestore Sync</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Satu sumber kebenaran tersinkron real-time antarperangkat.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <Briefcase className="h-5 w-5 text-emerald-600" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Payroll Harian</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Otomatis menghitung kehadiran masuk sebesar Rp 100.000/hari.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Google Cloud Auth + Login Form + Instant Demo Logins */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-slate-900">Masuk ke SinarKerja</h3>
              <p className="text-sm text-slate-500">
                {firebaseUser
                  ? 'Pilih akun demo instan atau masuk dengan Email / ID Karyawan.'
                  : 'Hubungkan akun Google terlebih dahulu untuk mengakses database Firestore multi-perangkat.'}
              </p>
            </div>

            {displayError && (
              <div
                role="alert"
                className="mt-4 space-y-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800"
              >
                <p className="font-semibold text-red-900">{displayError}</p>

                {unauthorizedDomain && (
                  <div className="space-y-2 border-t border-red-200/80 pt-2 text-red-800">
                    <p>
                      Jika aplikasi di-deploy di luar AI Studio (mis. Vercel), tambahkan domain berikut ke{' '}
                      <span className="font-semibold">Firebase Console → Authentication → Settings → Authorized domains</span>:
                    </p>
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-white px-2.5 py-1.5">
                      <code className="truncate font-mono text-[11px] font-semibold text-slate-900">
                        {unauthorizedDomain}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        {copiedDomain ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    </div>
                    <a
                      href={authSettingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
                    >
                      <span>Buka Pengaturan Authorized Domains Firebase</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {workspaceError && onRetryWorkspace && (
                  <button
                    type="button"
                    onClick={onRetryWorkspace}
                    className="rounded-lg bg-white px-3 py-1.5 font-semibold text-red-800 shadow-xs ring-1 ring-red-200 hover:bg-red-100"
                  >
                    Coba Muat Ulang Data Cloud
                  </button>
                )}
              </div>
            )}

            {/* Cloud Firestore Session Bar */}
            {authLoading ? (
              <div className="mt-4 h-12 animate-pulse rounded-xl bg-slate-100" />
            ) : !firebaseUser ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleGoogleConnect}
                className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {busy === 'google' ? 'Menghubungkan Google...' : 'Masuk dengan Google (Cloud Sync)'}
                </span>
              </button>
            ) : (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-900">Terhubung ke Cloud Firestore</p>
                  <p className="truncate text-emerald-700">{firebaseUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Ganti</span>
                </button>
              </div>
            )}

            {/* Email / Employee ID + PIN Login Form */}
            <form onSubmit={handleFormSubmit} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="login-identifier" className="block text-sm font-medium text-slate-700">
                  Email atau ID Karyawan
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Contoh: EMP-001 atau MGR-001"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div>
                <label htmlFor="login-pin" className="block text-sm font-medium text-slate-700">
                  PIN Akses
                </label>
                <div className="relative mt-1">
                  <input
                    id="login-pin"
                    type="password"
                    required
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Masukkan PIN (default demo: 123456)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 pr-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                  <Lock className="pointer-events-none absolute right-3.5 top-3 h-4 w-4 text-slate-400" />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null || workspaceLoading}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
              >
                <span>
                  {busy === 'form'
                    ? 'Memverifikasi...'
                    : workspaceLoading
                      ? 'Menyiapkan Data Cloud...'
                      : firebaseUser
                        ? 'Masuk'
                        : 'Hubungkan Google & Masuk'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-500">Login Demo Instan</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy !== null || workspaceLoading}
                onClick={() => handleDemoLogin('employee')}
                className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-left transition hover:bg-emerald-50 active:scale-[0.99] disabled:opacity-60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src="/src/assets/images/avatar_employee_demo_1796345937606.jpg"
                    alt="Budi Santoso"
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-full border border-emerald-200 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      Masuk Demo Karyawan (PWA Utama)
                    </p>
                    <p className="truncate font-mono text-xs text-slate-600 tabular-nums">
                      Budi Santoso · EMP-001 · PIN 123456
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700" />
              </button>

              <button
                type="button"
                disabled={busy !== null || workspaceLoading}
                onClick={() => handleDemoLogin('manager')}
                className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-left transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src="/src/assets/images/avatar_manager_demo_1796345937128.jpg"
                    alt="Rizky Pratama"
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      Masuk Demo Manajer (Backoffice)
                    </p>
                    <p className="truncate font-mono text-xs text-slate-600 tabular-nums">
                      Rizky Pratama · MGR-001 · PIN 123456
                    </p>
                  </div>
                </div>
                <ShieldCheck className="h-4 w-4 shrink-0 text-slate-700" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
