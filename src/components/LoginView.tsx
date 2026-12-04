import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Camera,
  CheckCircle2,
  Lock,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { Employee } from '../types';
import { hashPinClient } from '../lib/hrmStore';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  workspaceLoading: boolean;
  employees: Employee[];
  onGoogleSignIn: () => Promise<FirebaseUser | null>;
  onGoogleSignOut: () => Promise<void>;
  onSelectUser: (user: Employee) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  firebaseUser,
  authLoading,
  workspaceLoading,
  employees,
  onGoogleSignIn,
  onGoogleSignOut,
  onSelectUser,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState<'google' | 'form' | 'employee' | 'manager' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleConnect = async () => {
    setError(null);
    setBusy('google');
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungkan akun Google.');
    } finally {
      setBusy(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('form');
    try {
      if (!firebaseUser) {
        await onGoogleSignIn();
        setBusy(null);
        return;
      }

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setBusy(null);
    }
  };

  const handleDemoLogin = async (role: 'employee' | 'manager') => {
    setError(null);
    setBusy(role);
    try {
      if (!firebaseUser) {
        await onGoogleSignIn();
        return;
      }

      const targetCode = role === 'manager' ? 'MGR-001' : 'EMP-001';
      const found =
        employees.find((e) => e.employeeCode === targetCode && e.status === 'active') ||
        employees.find((e) => e.role === role && e.status === 'active');

      if (!found) {
        setError('Data demo sedang disiapkan di Firestore. Mohon tunggu sebentar lalu coba lagi.');
        return;
      }
      onSelectUser(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan akun demo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-10 px-4 py-8 lg:grid-cols-12 lg:px-8">
        {/* Left Column: Employee-first PWA & HRM Summary */}
        <div className="space-y-8 lg:col-span-6">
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

          <div className="space-y-4">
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
          <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-slate-900">Masuk ke SinarKerja</h3>
              <p className="text-sm text-slate-500">
                {firebaseUser
                  ? 'Pilih akun demo instan atau masuk dengan Email / ID Karyawan.'
                  : 'Hubungkan akun Google terlebih dahulu untuk mengakses database Firestore multi-perangkat.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {/* Cloud Firestore Session Bar */}
            {authLoading ? (
              <div className="mt-5 h-12 animate-pulse rounded-xl bg-slate-100" />
            ) : !firebaseUser ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleGoogleConnect}
                className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60"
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
              <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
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
            <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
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
                  placeholder="Contoh: EMP-001 atau budi@sinarkerja.id"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div>
                <label htmlFor="login-pin" className="block text-sm font-medium text-slate-700">
                  PIN Akses
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-pin"
                    type="password"
                    required
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Masukkan PIN (default demo: 123456)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 pr-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                  <Lock className="pointer-events-none absolute right-3.5 top-3 h-4 w-4 text-slate-400" />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy !== null || workspaceLoading}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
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

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-500">Login Demo Instan</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={busy !== null || workspaceLoading}
                onClick={() => handleDemoLogin('employee')}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-left transition hover:bg-emerald-50 active:scale-[0.99] disabled:opacity-60"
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
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-60"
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
