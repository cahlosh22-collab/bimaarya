import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Send,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  Employee,
  LeaveRequest,
  LeaveType,
  PayrollItem,
  WorkSchedule,
} from '../types';
import {
  checkInWithSelfie,
  checkOutWithSelfie,
  computePayrollItems,
  createLeaveRequest,
} from '../lib/hrmStore';
import {
  countDaysInclusive,
  formatDateDDMMMYYYY,
  formatFullDateWithDay,
  formatMonthLabel,
  formatRupiah,
  formatTimeHHMM,
  getCurrentMonthKey,
  getDayLabelFromNumber,
  getTodayDateKey,
} from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';
import { SelfieCameraModal } from './SelfieCameraModal';

type EmployeeTab = 'beranda' | 'presensi' | 'cuti' | 'laporan' | 'profil';

interface EmployeePWAProps {
  ownerUid: string;
  user: Employee;
  employees: Employee[];
  schedule: WorkSchedule | null;
  allAttendance: AttendanceRecord[];
  allLeaves: LeaveRequest[];
  allPayrollRecords: PayrollItem[];
  onLogout: () => void;
  onSwitchToBackoffice: () => void;
}

export const EmployeePWA: React.FC<EmployeePWAProps> = ({
  ownerUid,
  user,
  employees,
  schedule,
  allAttendance,
  allLeaves,
  allPayrollRecords,
  onLogout,
  onSwitchToBackoffice,
}) => {
  const [activeTab, setActiveTab] = useState<EmployeeTab>('beranda');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());

  const [toast, setToast] = useState<string | null>(null);
  const [cameraModal, setCameraModal] = useState<'check-in' | 'check-out' | null>(null);
  const [previewSelfie, setPreviewSelfie] = useState<{ src: string; title: string; meta: string } | null>(
    null,
  );

  // Leave form state
  const [leaveType, setLeaveType] = useState<LeaveType>('Tahunan');
  const [leaveStart, setLeaveStart] = useState(() => getTodayDateKey());
  const [leaveEnd, setLeaveEnd] = useState(() => getTodayDateKey());
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const todayKey = getTodayDateKey();

  const myAttendanceAll = useMemo(
    () =>
      allAttendance
        .filter((a) => a.employeeId === user.id)
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    [allAttendance, user.id],
  );

  const todayRecord = useMemo(
    () => myAttendanceAll.find((a) => a.dateKey === todayKey) ?? null,
    [myAttendanceAll, todayKey],
  );

  const attendanceList = useMemo(
    () => myAttendanceAll.filter((a) => a.dateKey.startsWith(selectedMonth)),
    [myAttendanceAll, selectedMonth],
  );

  const leaves = useMemo(
    () =>
      allLeaves
        .filter((l) => l.employeeId === user.id)
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [allLeaves, user.id],
  );

  const payrollCurrent = useMemo(() => {
    const items = computePayrollItems(employees, allAttendance, allPayrollRecords, selectedMonth);
    return items.find((p) => p.employeeId === user.id) ?? null;
  }, [employees, allAttendance, allPayrollRecords, selectedMonth, user.id]);

  const payrollHistory = useMemo(
    () =>
      allPayrollRecords
        .filter((p) => p.employeeId === user.id)
        .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth)),
    [allPayrollRecords, user.id],
  );

  const handleSelfieSubmit = async (payload: {
    selfieDataUrl: string;
    lat: number | null;
    lng: number | null;
    accuracy: number | null;
    locationLabel: string;
  }) => {
    if (cameraModal === 'check-in') {
      await checkInWithSelfie(ownerUid, user, schedule, payload);
      showToast('Check-In selfie tersinkron ke Firestore.');
    } else if (cameraModal === 'check-out' && todayRecord) {
      await checkOutWithSelfie(todayRecord.id, payload);
      showToast('Check-Out selfie tersinkron ke Firestore.');
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveError(null);
    setSubmittingLeave(true);
    try {
      await createLeaveRequest(ownerUid, user, {
        leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason,
      });
      setLeaveReason('');
      showToast('Pengajuan cuti dikirim ke manajer.');
    } catch (err) {
      setLeaveError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan cuti.');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const monthOptions = useMemo(() => {
    const cur = getCurrentMonthKey();
    const [y, m] = cur.split('-').map(Number);
    const list: string[] = [];
    for (let i = 0; i < 6; i++) {
      const dt = new Date(y, m - 1 - i, 1);
      list.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
    }
    return list;
  }, []);

  const reportStats = useMemo(() => {
    const hadir = attendanceList.filter((a) => a.status === 'Hadir').length;
    const terlambat = attendanceList.filter((a) => a.status === 'Terlambat').length;
    const totalMasuk = hadir + terlambat;
    const cutiDisetujui = leaves.filter(
      (l) => l.status === 'Disetujui' && l.startDate.startsWith(selectedMonth),
    ).length;
    return {
      hadir,
      terlambat,
      totalMasuk,
      cutiDisetujui,
      estimatedWage: payrollCurrent?.totalPay ?? totalMasuk * user.dailyRate,
    };
  }, [attendanceList, leaves, selectedMonth, payrollCurrent, user.dailyRate]);

  const handleDownloadCsv = () => {
    const header = [
      'Tanggal',
      'Status',
      'Check-In',
      'Lokasi Check-In',
      'Check-Out',
      'Lokasi Check-Out',
      'Upah Harian',
    ];
    const rows = attendanceList.map((r) => [
      formatDateDDMMMYYYY(r.dateKey),
      r.status,
      formatTimeHHMM(r.checkInAt),
      `"${r.checkInLocationLabel.replace(/"/g, '""')}"`,
      formatTimeHHMM(r.checkOutAt),
      `"${(r.checkOutLocationLabel ?? '-').replace(/"/g, '""')}"`,
      String(r.dailyWageEarned),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan-Presensi-${user.employeeCode}-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canCheckIn = !todayRecord;
  const canCheckOut = Boolean(todayRecord && !todayRecord.checkOutAt);

  const navItems: { id: EmployeeTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'presensi', label: 'Presensi', icon: Camera },
    { id: 'cuti', label: 'Cuti', icon: Calendar },
    { id: 'laporan', label: 'Laporan', icon: FileText },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  const statusTextColor = (status: string) => {
    if (status === 'Hadir' || status === 'Disetujui' || status === 'Dibayar') return 'text-emerald-700';
    if (status === 'Terlambat' || status === 'Menunggu' || status === 'Final') return 'text-amber-700';
    return 'text-red-700';
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20 text-slate-900 lg:pb-10">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
              SK
            </div>
            <span className="truncate text-base font-bold tracking-tight text-slate-900">
              SinarKerja
            </span>
          </div>

          <nav className="hidden items-center gap-6 lg:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-emerald-600 text-emerald-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton variant="subtle" />
            {user.role === 'manager' && (
              <button
                type="button"
                onClick={onSwitchToBackoffice}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Backoffice</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8">
        {toast && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="text-emerald-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TAB 1: BERANDA */}
        {activeTab === 'beranda' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-3xl border border-slate-200 bg-white p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {formatFullDateWithDay(todayKey)}
                    </p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                      Halo, {user.fullName}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {user.positionTitle} · <span className="font-mono text-xs">{user.employeeCode}</span>
                    </p>
                  </div>
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-800">
                      {user.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <span>
                    Jam Kerja:{' '}
                    <strong className="font-mono text-slate-900 tabular-nums">
                      {schedule?.checkInTime ?? '08:00'} – {schedule?.checkOutTime ?? '17:00'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tarif Harian:{' '}
                    <strong className="font-mono text-emerald-700 tabular-nums">
                      {formatRupiah(user.dailyRate)}/hari
                    </strong>
                  </span>
                </div>

                <div className="mt-6">
                  {canCheckIn && (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-600">
                        Anda belum melakukan Check-In hari ini. Ambil foto selfie beserta lokasi GPS untuk mencatat kehadiran.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCameraModal('check-in')}
                        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
                      >
                        <Camera className="h-5 w-5" />
                        <span>Check-In Selfie Sekarang</span>
                      </button>
                    </div>
                  )}

                  {canCheckOut && todayRecord && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-4 rounded-2xl bg-emerald-50 p-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={todayRecord.checkInSelfie}
                            alt="Selfie Check-In"
                            className="h-14 w-14 shrink-0 rounded-xl border border-emerald-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-emerald-900">
                              Sudah Check-In · {todayRecord.status}
                            </p>
                            <p className="font-mono text-xs text-emerald-800 tabular-nums">
                              Masuk pukul {formatTimeHHMM(todayRecord.checkInAt)}
                            </p>
                            <p className="truncate font-mono text-[11px] text-emerald-700 tabular-nums">
                              {todayRecord.checkInLocationLabel}
                            </p>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCameraModal('check-out')}
                        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-slate-900 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98]"
                      >
                        <Camera className="h-5 w-5" />
                        <span>Check-Out Selfie Pulang</span>
                      </button>
                    </div>
                  )}

                  {todayRecord && todayRecord.checkOutAt && (
                    <div className="space-y-3 rounded-2xl bg-slate-50 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          Presensi Hari Ini Selesai
                        </span>
                        <span className={`text-xs font-semibold ${statusTextColor(todayRecord.status)}`}>
                          {todayRecord.status} · +{formatRupiah(todayRecord.dailyWageEarned)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={todayRecord.checkInSelfie}
                            alt="Selfie Check-In"
                            className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                          />
                          <div>
                            <p className="text-slate-500">Check-In</p>
                            <p className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatTimeHHMM(todayRecord.checkInAt)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5">
                          {todayRecord.checkOutSelfie && (
                            <img
                              src={todayRecord.checkOutSelfie}
                              alt="Selfie Check-Out"
                              className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                            />
                          )}
                          <div>
                            <p className="text-slate-500">Check-Out</p>
                            <p className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatTimeHHMM(todayRecord.checkOutAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Masuk ({formatMonthLabel(selectedMonth)})
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {reportStats.totalMasuk} <span className="text-sm font-medium text-slate-500">Hari</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {reportStats.hadir} tepat waktu · {reportStats.terlambat} terlambat
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Akumulasi Gaji Harian</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                    {formatRupiah(reportStats.estimatedWage)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    {reportStats.totalMasuk} × {formatRupiah(user.dailyRate)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-3xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Riwayat Presensi Terakhir</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('presensi')}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Lihat Semua
                  </button>
                </div>

                <div className="mt-4 divide-y divide-slate-100">
                  {attendanceList.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      Belum ada catatan kehadiran di bulan ini.
                    </p>
                  ) : (
                    attendanceList.slice(0, 4).map((rec) => (
                      <div key={rec.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={rec.checkInSelfie}
                            alt={`Selfie ${formatDateDDMMMYYYY(rec.dateKey)}`}
                            className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                          <div className="min-w-0">
                            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                              {formatDateDDMMMYYYY(rec.dateKey)}
                            </p>
                            <p className="truncate font-mono text-xs text-slate-500 tabular-nums">
                              In {formatTimeHHMM(rec.checkInAt)} · Out {formatTimeHHMM(rec.checkOutAt)}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={`text-xs font-semibold ${statusTextColor(rec.status)}`}>
                            {rec.status}
                          </p>
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {formatRupiah(rec.dailyWageEarned)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Status Pengajuan Cuti</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('cuti')}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Ajukan Cuti
                  </button>
                </div>

                <div className="mt-4 divide-y divide-slate-100">
                  {leaves.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500">Belum ada pengajuan cuti.</p>
                  ) : (
                    leaves.slice(0, 3).map((lv) => (
                      <div key={lv.id} className="py-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">Cuti {lv.leaveType}</p>
                          <span className={`text-xs font-semibold ${statusTextColor(lv.status)}`}>
                            {lv.status}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)} ({lv.totalDays} hari)
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PRESENSI */}
        {activeTab === 'presensi' && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Presensi Selfie &amp; GPS</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Tanggal hari ini:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {formatDateDDMMMYYYY(todayKey)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {canCheckIn && (
                  <button
                    type="button"
                    onClick={() => setCameraModal('check-in')}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Check-In Selfie</span>
                  </button>
                )}
                {canCheckOut && (
                  <button
                    type="button"
                    onClick={() => setCameraModal('check-out')}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Check-Out Selfie</span>
                  </button>
                )}
                {!canCheckIn && !canCheckOut && (
                  <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Check-In &amp; Check-Out Selesai
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <h3 className="text-base font-bold text-slate-900">Catatan Kehadiran</h3>
                <select
                  aria-label="Filter bulan kehadiran"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              {attendanceList.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Belum ada catatan Check-In / Check-Out pada periode {formatMonthLabel(selectedMonth)}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {attendanceList.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatDateDDMMMYYYY(rec.dateKey)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className={`font-semibold ${statusTextColor(rec.status)}`}>
                            {rec.status}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono text-xs text-emerald-700 tabular-nums">
                            {formatRupiah(rec.dailyWageEarned)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            Check-In: {formatTimeHHMM(rec.checkInAt)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            Check-Out: {formatTimeHHMM(rec.checkOutAt)}
                          </span>
                        </div>

                        <p className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">{rec.checkInLocationLabel}</span>
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewSelfie({
                              src: rec.checkInSelfie,
                              title: `Foto Check-In · ${formatDateDDMMMYYYY(rec.dateKey)}`,
                              meta: `Pukul ${formatTimeHHMM(rec.checkInAt)} · ${rec.checkInLocationLabel}`,
                            })
                          }
                          className="group flex flex-col items-center gap-1"
                        >
                          <img
                            src={rec.checkInSelfie}
                            alt="Selfie Check-In"
                            className="h-12 w-12 rounded-xl border border-slate-200 object-cover transition group-hover:opacity-80"
                          />
                          <span className="text-[10px] font-medium text-slate-500">Check-In</span>
                        </button>

                        {rec.checkOutSelfie ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSelfie({
                                src: rec.checkOutSelfie!,
                                title: `Foto Check-Out · ${formatDateDDMMMYYYY(rec.dateKey)}`,
                                meta: `Pukul ${formatTimeHHMM(rec.checkOutAt)} · ${rec.checkOutLocationLabel ?? '-'}`,
                              })
                            }
                            className="group flex flex-col items-center gap-1"
                          >
                            <img
                              src={rec.checkOutSelfie}
                              alt="Selfie Check-Out"
                              className="h-12 w-12 rounded-xl border border-slate-200 object-cover transition group-hover:opacity-80"
                            />
                            <span className="text-[10px] font-medium text-slate-500">Check-Out</span>
                          </button>
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-slate-200 text-[10px] text-slate-400">
                            Belum
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CUTI */}
        {activeTab === 'cuti' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="text-lg font-bold text-slate-900">Ajukan Cuti / Izin</h2>
              <p className="mt-1 text-sm text-slate-500">
                Pengajuan akan langsung masuk ke panel Manajer untuk disetujui.
              </p>

              {leaveError && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {leaveError}
                </div>
              )}

              <form onSubmit={handleLeaveSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="leave-type" className="block text-sm font-medium text-slate-700">
                    Jenis Pengajuan
                  </label>
                  <select
                    id="leave-type"
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  >
                    <option value="Tahunan">Cuti Tahunan</option>
                    <option value="Sakit">Cuti Sakit</option>
                    <option value="Izin">Izin Keperluan Khusus</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="leave-start" className="block text-sm font-medium text-slate-700">
                      Tanggal Mulai
                    </label>
                    <input
                      id="leave-start"
                      type="date"
                      required
                      value={leaveStart}
                      onChange={(e) => {
                        setLeaveStart(e.target.value);
                        if (e.target.value > leaveEnd) setLeaveEnd(e.target.value);
                      }}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {formatDateDDMMMYYYY(leaveStart)}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="leave-end" className="block text-sm font-medium text-slate-700">
                      Tanggal Selesai
                    </label>
                    <input
                      id="leave-end"
                      type="date"
                      required
                      min={leaveStart}
                      value={leaveEnd}
                      onChange={(e) => setLeaveEnd(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {formatDateDDMMMYYYY(leaveEnd)}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  Durasi pengajuan:{' '}
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {countDaysInclusive(leaveStart, leaveEnd)} hari
                  </strong>
                </div>

                <div>
                  <label htmlFor="leave-reason" className="block text-sm font-medium text-slate-700">
                    Alasan Lengkap
                  </label>
                  <textarea
                    id="leave-reason"
                    required
                    rows={3}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Tuliskan alasan cuti atau izin..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingLeave}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  <span>{submittingLeave ? 'Mengirim...' : 'Kirim Pengajuan Cuti'}</span>
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h3 className="text-lg font-bold text-slate-900">Riwayat Pengajuan Cuti</h3>
              <div className="mt-4 divide-y divide-slate-100">
                {leaves.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Belum ada pengajuan cuti yang dikirim.
                  </p>
                ) : (
                  leaves.map((lv) => (
                    <div key={lv.id} className="space-y-1.5 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">Cuti {lv.leaveType}</span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {lv.totalDays} hari
                          </span>
                        </div>
                        <span className={`text-xs font-bold ${statusTextColor(lv.status)}`}>
                          {lv.status}
                        </span>
                      </div>

                      <p className="font-mono text-xs text-slate-600 tabular-nums">
                        {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)}
                      </p>
                      <p className="text-sm text-slate-700">{lv.reason}</p>

                      {lv.reviewerNote && (
                        <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          Catatan Manajer: {lv.reviewerNote}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LAPORAN */}
        {activeTab === 'laporan' && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Laporan Kehadiran &amp; Upah Harian</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Periode {formatMonthLabel(selectedMonth)} · Perhitungan otomatis Rp 100.000/hari masuk
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Pilih bulan laporan"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-emerald-600" />
                  <span>Unduh CSV</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium text-slate-500">Total Hari Masuk</p>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {reportStats.totalMasuk}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium text-slate-500">Tepat Waktu</p>
                <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                  {reportStats.hadir}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium text-slate-500">Terlambat</p>
                <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                  {reportStats.terlambat}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium text-slate-500">Cuti Disetujui</p>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {reportStats.cutiDisetujui}
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-bold text-slate-900">Rincian Harian Periode Ini</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-4">Tanggal</th>
                      <th className="py-3 pr-4">Check-In</th>
                      <th className="py-3 pr-4">Check-Out</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Upah Harian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendanceList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          Tidak ada data presensi pada bulan ini.
                        </td>
                      </tr>
                    ) : (
                      attendanceList.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4 font-mono font-medium text-slate-900 tabular-nums">
                            {formatDateDDMMMYYYY(rec.dateKey)}
                          </td>
                          <td className="py-3 pr-4 font-mono text-slate-700 tabular-nums">
                            {formatTimeHHMM(rec.checkInAt)}
                          </td>
                          <td className="py-3 pr-4 font-mono text-slate-700 tabular-nums">
                            {formatTimeHHMM(rec.checkOutAt)}
                          </td>
                          <td className={`py-3 pr-4 font-semibold ${statusTextColor(rec.status)}`}>
                            {rec.status}
                          </td>
                          <td className="py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(rec.dailyWageEarned)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50/80">
                      <td colSpan={4} className="px-2 py-3.5 text-sm font-bold text-slate-900">
                        Total Upah ({reportStats.totalMasuk} hari masuk)
                      </td>
                      <td className="px-2 py-3.5 text-right font-mono text-base font-bold text-emerald-700 tabular-nums">
                        {formatRupiah(reportStats.estimatedWage)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PROFIL (BIODATA DAN GAJI) */}
        {activeTab === 'profil' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <div className="rounded-3xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-4">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-lg font-bold text-emerald-800">
                      {user.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{user.fullName}</h2>
                    <p className="text-sm text-slate-600">
                      {user.positionTitle} · {user.department}
                    </p>
                  </div>
                </div>

                <dl className="mt-6 divide-y divide-slate-100 text-sm">
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-500">ID Karyawan</dt>
                    <dd className="font-mono font-semibold text-slate-900">{user.employeeCode}</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-500">Email</dt>
                    <dd className="font-medium text-slate-900">{user.email}</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-500">No. Telepon</dt>
                    <dd className="font-mono text-slate-900 tabular-nums">{user.phone}</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-500">Tanggal Bergabung</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatDateDDMMMYYYY(user.joinDate)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-slate-500">Hari Kerja Standar</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {schedule?.workDays.map(getDayLabelFromNumber).join(', ') ?? '-'}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
                  <PWAInstallButton variant="primary" />
                  {user.role === 'manager' && (
                    <button
                      type="button"
                      onClick={onSwitchToBackoffice}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                    >
                      <Briefcase className="h-4 w-4" />
                      <span>Buka Panel Backoffice</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Ganti Akun / Keluar</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-6 lg:col-span-6">
              <div className="rounded-3xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Wallet className="h-5 w-5 text-emerald-600" />
                    <h3 className="text-lg font-bold text-slate-900">Rincian Gaji Harian</h3>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                    {formatRupiah(user.dailyRate)} / hari
                  </span>
                </div>

                {payrollCurrent && (
                  <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
                    <div className="flex items-center justify-between text-xs text-emerald-800">
                      <span>Periode {formatMonthLabel(payrollCurrent.periodMonth)}</span>
                      <span className="font-bold">{payrollCurrent.status}</span>
                    </div>
                    <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                      {formatRupiah(payrollCurrent.totalPay)}
                    </p>
                    <dl className="mt-4 space-y-2 border-t border-emerald-200/80 pt-3 text-xs text-slate-700">
                      <div className="flex justify-between">
                        <dt>
                          Kehadiran Tercatat ({payrollCurrent.daysPresent} hari ×{' '}
                          {formatRupiah(payrollCurrent.dailyRate)})
                        </dt>
                        <dd className="font-mono font-semibold tabular-nums">
                          {formatRupiah(payrollCurrent.basePay)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Tunjangan / Bonus</dt>
                        <dd className="font-mono font-semibold text-emerald-700 tabular-nums">
                          +{formatRupiah(payrollCurrent.bonus)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Potongan</dt>
                        <dd className="font-mono font-semibold text-red-700 tabular-nums">
                          -{formatRupiah(payrollCurrent.deduction)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}

                <h4 className="mt-6 text-sm font-bold text-slate-900">Riwayat Slip Gaji</h4>
                <div className="mt-3 divide-y divide-slate-100">
                  {payrollHistory.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500">
                      Belum ada riwayat slip gaji yang difinalisasi.
                    </p>
                  ) : (
                    payrollHistory.map((item) => (
                      <div key={item.periodMonth} className="flex items-center justify-between py-3 text-sm">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {formatMonthLabel(item.periodMonth)}
                          </p>
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {item.daysPresent} hari masuk
                            {item.paidAt ? ` · Dibayar ${formatDateDDMMMYYYY(item.paidAt)}` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatRupiah(item.totalPay)}
                          </p>
                          <p className={`text-xs font-semibold ${statusTextColor(item.status)}`}>
                            {item.status}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <nav
        aria-label="Navigasi Mobile Karyawan"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-center pb-safe">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {cameraModal && (
        <SelfieCameraModal
          mode={cameraModal}
          onClose={() => setCameraModal(null)}
          onSubmit={handleSelfieSubmit}
        />
      )}

      {previewSelfie && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <p className="text-sm font-bold text-slate-900">{previewSelfie.title}</p>
              <button
                type="button"
                onClick={() => setPreviewSelfie(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewSelfie.src}
              alt={previewSelfie.title}
              className="aspect-square w-full object-cover"
            />
            <div className="px-5 py-3.5 font-mono text-xs text-slate-600 tabular-nums">
              {previewSelfie.meta}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
