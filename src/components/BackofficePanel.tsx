import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  HolidayItem,
  LeaveRequest,
  PayrollItem,
  PayrollStatus,
  Position,
  UserRole,
  WorkSchedule,
} from '../types';
import {
  computePayrollItems,
  recordManualAttendance,
  removeEmployee,
  removePosition,
  reviewLeaveRequest,
  saveEmployee,
  savePayrollRecord,
  savePosition,
  saveWorkSchedule,
} from '../lib/hrmStore';
import {
  formatDateDDMMMYYYY,
  formatMonthLabel,
  formatRupiah,
  formatTimeHHMM,
  getCurrentMonthKey,
  getDayLabelFromNumber,
  getTodayDateKey,
} from '../utils/format';

type BackofficeSection = 'overview' | 'employees' | 'schedule' | 'attendance' | 'payroll';

interface BackofficePanelProps {
  ownerUid: string;
  user: Employee;
  employees: Employee[];
  positions: Position[];
  schedule: WorkSchedule | null;
  attendanceLogs: AttendanceRecord[];
  leaves: LeaveRequest[];
  payrollRecords: PayrollItem[];
  onLogout: () => void;
  onSwitchToEmployeePWA: () => void;
}

export const BackofficePanel: React.FC<BackofficePanelProps> = ({
  ownerUid,
  user,
  employees,
  positions,
  schedule,
  attendanceLogs,
  leaves,
  payrollRecords,
  onLogout,
  onSwitchToEmployeePWA,
}) => {
  const [section, setSection] = useState<BackofficeSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [empSubTab, setEmpSubTab] = useState<'employees' | 'positions'>('employees');
  const [attSubTab, setAttSubTab] = useState<'attendance' | 'leaves'>('attendance');
  const [attDateFilter, setAttDateFilter] = useState<string>('');
  const [attSearch, setAttSearch] = useState('');
  const [leaveFilter, setLeaveFilter] = useState<'ALL' | 'Menunggu' | 'Disetujui' | 'Ditolak'>('ALL');
  const [payrollMonth, setPayrollMonth] = useState<string>(() => getCurrentMonthKey());

  const [inspectSelfie, setInspectSelfie] = useState<{ src: string; title: string; meta: string } | null>(
    null,
  );
  const [employeeModal, setEmployeeModal] = useState<{ open: boolean; editing: Employee | null }>({
    open: false,
    editing: null,
  });
  const [positionModal, setPositionModal] = useState<{ open: boolean; editing: Position | null }>({
    open: false,
    editing: null,
  });
  const [manualAttModal, setManualAttModal] = useState(false);
  const [leaveReviewModal, setLeaveReviewModal] = useState<{
    leave: LeaveRequest;
    decision: 'Disetujui' | 'Ditolak';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  const [empForm, setEmpForm] = useState({
    employeeCode: '',
    fullName: '',
    email: '',
    phone: '',
    pin: '123456',
    role: 'employee' as UserRole,
    positionId: '',
    dailyRate: '100000',
    joinDate: getTodayDateKey(),
    status: 'active' as 'active' | 'inactive',
  });

  const [posForm, setPosForm] = useState({
    title: '',
    department: '',
    dailyRate: '100000',
  });

  const [schedDraft, setSchedDraft] = useState<{
    workDays: number[];
    checkInTime: string;
    checkOutTime: string;
    lateToleranceMinutes: number;
    holidays: HolidayItem[];
  } | null>(null);
  const activeSchedForm = schedDraft ?? {
    workDays: schedule?.workDays ?? [1, 2, 3, 4, 5, 6],
    checkInTime: schedule?.checkInTime ?? '08:00',
    checkOutTime: schedule?.checkOutTime ?? '17:00',
    lateToleranceMinutes: schedule?.lateToleranceMinutes ?? 15,
    holidays: schedule?.holidays ?? [],
  };
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayLabel, setNewHolidayLabel] = useState('');

  const [manualAttForm, setManualAttForm] = useState({
    employeeId: '',
    dateKey: getTodayDateKey(),
    status: 'Hadir' as AttendanceStatus,
    checkInTime: '08:00',
    checkOutTime: '17:00',
    notes: '',
  });

  const [payrollEdits, setPayrollEdits] = useState<Record<string, { bonus: string; deduction: string }>>({});

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const todayKey = getTodayDateKey();
  const currentMonth = getCurrentMonthKey();

  const overview = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.status === 'active');
    const todayAttendance = attendanceLogs
      .filter((a) => a.dateKey === todayKey)
      .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
    const lateToday = todayAttendance.filter((a) => a.status === 'Terlambat').length;
    const pendingLeavesCount = leaves.filter((l) => l.status === 'Menunggu').length;
    const estimatedMonthlyPayroll = attendanceLogs
      .filter(
        (a) =>
          a.dateKey.startsWith(currentMonth) && (a.status === 'Hadir' || a.status === 'Terlambat'),
      )
      .reduce((sum, a) => sum + (a.dailyWageEarned ?? 100000), 0);

    return {
      totalActiveEmployees: activeEmployees.length,
      checkedInToday: todayAttendance.length,
      lateToday,
      pendingLeavesCount,
      estimatedMonthlyPayroll,
      todayAttendance,
    };
  }, [employees, attendanceLogs, leaves, todayKey, currentMonth]);

  const payrollItems = useMemo(
    () => computePayrollItems(employees, attendanceLogs, payrollRecords, payrollMonth),
    [employees, attendanceLogs, payrollRecords, payrollMonth],
  );

  const monthOptions = useMemo(() => {
    const [y, m] = currentMonth.split('-').map(Number);
    const list: string[] = [];
    for (let i = 0; i < 6; i++) {
      const dt = new Date(y, m - 1 - i, 1);
      list.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
    }
    return list;
  }, [currentMonth]);

  const filteredAttendance = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return attendanceLogs
      .filter((r) => (!attDateFilter ? true : r.dateKey === attDateFilter))
      .filter((r) =>
        !q
          ? true
          : r.employeeName.toLowerCase().includes(q) || r.employeeCode.toLowerCase().includes(q),
      )
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.checkInAt.localeCompare(a.checkInAt));
  }, [attendanceLogs, attDateFilter, attSearch]);

  const filteredLeaves = useMemo(() => {
    const sorted = [...leaves].sort((a, b) => {
      if (a.status === 'Menunggu' && b.status !== 'Menunggu') return -1;
      if (a.status !== 'Menunggu' && b.status === 'Menunggu') return 1;
      return b.startDate.localeCompare(a.startDate);
    });
    if (leaveFilter === 'ALL') return sorted;
    return sorted.filter((l) => l.status === leaveFilter);
  }, [leaves, leaveFilter]);

  const openAddEmployee = () => {
    const firstPos = positions[0];
    setEmpForm({
      employeeCode: `EMP-${String(employees.length + 1).padStart(3, '0')}`,
      fullName: '',
      email: '',
      phone: '',
      pin: '123456',
      role: 'employee',
      positionId: firstPos?.id ?? '',
      dailyRate: String(firstPos?.dailyRate ?? 100000),
      joinDate: getTodayDateKey(),
      status: 'active',
    });
    setEmployeeModal({ open: true, editing: null });
  };

  const openEditEmployee = (emp: Employee) => {
    setEmpForm({
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      pin: '',
      role: emp.role,
      positionId: emp.positionId,
      dailyRate: String(emp.dailyRate),
      joinDate: emp.joinDate,
      status: emp.status,
    });
    setEmployeeModal({ open: true, editing: emp });
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    try {
      await saveEmployee(
        ownerUid,
        {
          ...empForm,
          dailyRate: Number(empForm.dailyRate),
        },
        positions,
        employeeModal.editing,
      );
      showToast(
        employeeModal.editing ? 'Data karyawan diperbarui.' : 'Karyawan baru berhasil ditambahkan.',
      );
      setEmployeeModal({ open: false, editing: null });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menyimpan data karyawan.');
    }
  };

  const handleDeleteEmployee = async (emp: Employee) => {
    if (emp.id === user.id) {
      setErrorBanner('Tidak dapat menghapus akun yang sedang digunakan.');
      return;
    }
    try {
      await removeEmployee(emp.id);
      showToast(`Karyawan ${emp.fullName} dihapus.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menghapus karyawan.');
    }
  };

  const openAddPosition = () => {
    setPosForm({ title: '', department: '', dailyRate: '100000' });
    setPositionModal({ open: true, editing: null });
  };

  const openEditPosition = (pos: Position) => {
    setPosForm({ title: pos.title, department: pos.department, dailyRate: String(pos.dailyRate) });
    setPositionModal({ open: true, editing: pos });
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    try {
      await savePosition(
        ownerUid,
        { ...posForm, dailyRate: Number(posForm.dailyRate) },
        positionModal.editing?.id,
      );
      showToast(positionModal.editing ? 'Data jabatan diperbarui.' : 'Jabatan baru ditambahkan.');
      setPositionModal({ open: false, editing: null });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menyimpan jabatan.');
    }
  };

  const handleDeletePosition = async (pos: Position) => {
    if (employees.some((e) => e.positionId === pos.id)) {
      setErrorBanner('Jabatan masih digunakan oleh karyawan aktif.');
      return;
    }
    try {
      await removePosition(pos.id);
      showToast(`Jabatan ${pos.title} dihapus.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menghapus jabatan.');
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedule) return;
    setErrorBanner(null);
    try {
      await saveWorkSchedule(schedule.id, activeSchedForm);
      setSchedDraft(null);
      showToast('Pengaturan hari dan jam kerja disimpan.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    }
  };

  const handleToggleWorkDay = (dayNum: number) => {
    const exists = activeSchedForm.workDays.includes(dayNum);
    const next = exists
      ? activeSchedForm.workDays.filter((d) => d !== dayNum)
      : [...activeSchedForm.workDays, dayNum].sort();
    setSchedDraft({ ...activeSchedForm, workDays: next });
  };

  const handleAddHoliday = () => {
    if (!newHolidayDate || !newHolidayLabel.trim()) return;
    setSchedDraft({
      ...activeSchedForm,
      holidays: [
        ...activeSchedForm.holidays.filter((h) => h.date !== newHolidayDate),
        { date: newHolidayDate, label: newHolidayLabel.trim() },
      ].sort((a, b) => a.date.localeCompare(b.date)),
    });
    setNewHolidayDate('');
    setNewHolidayLabel('');
  };

  const handleSaveManualAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmp = employees.find((emp) => emp.id === manualAttForm.employeeId);
    if (!targetEmp) return;
    const existingRec = attendanceLogs.find(
      (a) => a.employeeId === targetEmp.id && a.dateKey === manualAttForm.dateKey,
    );
    try {
      await recordManualAttendance(ownerUid, targetEmp, manualAttForm, existingRec);
      setManualAttModal(false);
      showToast('Kehadiran manual berhasil dicatat.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal mencatat kehadiran.');
    }
  };

  const handleConfirmLeaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveReviewModal) return;
    try {
      await reviewLeaveRequest(
        leaveReviewModal.leave.id,
        ownerUid,
        user.fullName,
        leaveReviewModal.decision,
        reviewNote,
      );
      setLeaveReviewModal(null);
      setReviewNote('');
      showToast(`Pengajuan cuti ${leaveReviewModal.decision.toLowerCase()}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal memperbarui status cuti.');
    }
  };

  const handleSavePayrollRow = async (item: PayrollItem, status: PayrollStatus) => {
    const targetEmp = employees.find((e) => e.id === item.employeeId);
    if (!targetEmp) return;
    const edit = payrollEdits[item.employeeId] ?? {
      bonus: String(item.bonus),
      deduction: String(item.deduction),
    };
    try {
      await savePayrollRecord(
        ownerUid,
        targetEmp,
        payrollMonth,
        item.daysPresent,
        item.basePay,
        Number(edit.bonus) || 0,
        Number(edit.deduction) || 0,
        status,
        item.id,
      );
      showToast(`Payroll ${item.employeeName} diperbarui ke ${status}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menyimpan payroll.');
    }
  };

  const handleExportPayrollCsv = () => {
    const header = [
      'ID',
      'Nama',
      'Jabatan',
      'Periode',
      'Hari Masuk',
      'Tarif Harian',
      'Bonus',
      'Potongan',
      'Total Gaji',
      'Status',
    ];
    const rows = payrollItems.map((item) => {
      const edit = payrollEdits[item.employeeId];
      const bonus = Number(edit?.bonus ?? item.bonus) || 0;
      const deduction = Number(edit?.deduction ?? item.deduction) || 0;
      const total = Math.max(0, item.basePay + bonus - deduction);
      return [
        item.employeeCode,
        `"${item.employeeName.replace(/"/g, '""')}"`,
        `"${item.positionTitle.replace(/"/g, '""')}"`,
        formatMonthLabel(item.periodMonth),
        String(item.daysPresent),
        String(item.dailyRate),
        String(bonus),
        String(deduction),
        String(total),
        item.status,
      ];
    });
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Payroll-SinarKerja-${payrollMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sidebarItems: { id: BackofficeSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'employees', label: 'Karyawan & Jabatan', icon: Users },
    { id: 'schedule', label: 'Hari & Jam Kerja', icon: CalendarClock },
    { id: 'attendance', label: 'Kehadiran & Cuti', icon: ClipboardList },
    { id: 'payroll', label: 'Payroll Harian', icon: Wallet },
  ];

  const sectionTitleMap: Record<BackofficeSection, string> = {
    overview: 'Ringkasan Operasional',
    employees: 'Data Karyawan & Jabatan',
    schedule: 'Data Hari & Jam Kerja',
    attendance: 'Data Kehadiran & Pengajuan Cuti',
    payroll: 'Payroll Gaji Harian',
  };

  const statusTextColor = (status: string) => {
    if (status === 'Hadir' || status === 'Disetujui' || status === 'Dibayar' || status === 'active') {
      return 'text-emerald-700';
    }
    if (status === 'Terlambat' || status === 'Menunggu' || status === 'Final') {
      return 'text-amber-700';
    }
    return 'text-red-700';
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
              SK
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">SinarKerja</p>
              <p className="text-[11px] text-slate-500">Backoffice Manajemen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-emerald-50 font-semibold text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4">
          <div className="flex items-center gap-3">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-xs font-bold">
                {user.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
              <p className="truncate font-mono text-[11px] text-slate-500">{user.employeeCode}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToEmployeePWA}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
          >
            <Smartphone className="h-4 w-4 text-emerald-600" />
            <span>Buka Mode PWA Karyawan</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Ganti Akun / Keluar</span>
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                Backoffice <span aria-hidden="true">/</span> {sectionTitleMap[section]}
              </p>
              <h1 className="truncate text-base font-bold text-slate-900">
                {sectionTitleMap[section]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden font-mono text-xs text-slate-500 tabular-nums sm:inline">
              {formatDateDDMMMYYYY(todayKey)}
            </span>
            <button
              type="button"
              onClick={onSwitchToEmployeePWA}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <Smartphone className="h-4 w-4" />
              <span>PWA Karyawan</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 p-4 lg:p-8">
          {toast && (
            <div
              role="status"
              className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
            >
              <span>{toast}</span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* SECTION 1: RINGKASAN */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Karyawan Aktif</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {overview.totalActiveEmployees}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{positions.length} jabatan terdaftar</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Check-In Hari Ini</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                    {overview.checkedInToday}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{overview.lateToday} tercatat terlambat</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Cuti Menunggu Persetujuan</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                    {overview.pendingLeavesCount}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('attendance');
                      setAttSubTab('leaves');
                    }}
                    className="mt-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Tinjau Pengajuan
                  </button>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">Estimasi Payroll Bulan Ini</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatRupiah(overview.estimatedMonthlyPayroll)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Model harian Rp 100.000/hari</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Presensi Selfie Hari Ini ({formatDateDDMMMYYYY(todayKey)})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tersinkron real-time dari Firestore aplikasi Mobile PWA karyawan
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('attendance');
                      setAttSubTab('attendance');
                    }}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Semua Kehadiran
                  </button>
                </div>

                {overview.todayAttendance.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Belum ada karyawan yang melakukan Check-In hari ini.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-4">Karyawan</th>
                          <th className="py-2.5 pr-4">Check-In</th>
                          <th className="py-2.5 pr-4">Check-Out</th>
                          <th className="py-2.5 pr-4">Lokasi GPS</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 text-right">Foto Selfie</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.todayAttendance.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-slate-900">{rec.employeeName}</p>
                              <p className="font-mono text-xs text-slate-500">
                                {rec.employeeCode} · {rec.positionTitle}
                              </p>
                            </td>
                            <td className="py-3 pr-4 font-mono text-slate-800 tabular-nums">
                              {formatTimeHHMM(rec.checkInAt)}
                            </td>
                            <td className="py-3 pr-4 font-mono text-slate-800 tabular-nums">
                              {formatTimeHHMM(rec.checkOutAt)}
                            </td>
                            <td className="max-w-[200px] truncate py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                              {rec.checkInLocationLabel}
                            </td>
                            <td className={`py-3 pr-4 font-semibold ${statusTextColor(rec.status)}`}>
                              {rec.status}
                            </td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectSelfie({
                                    src: rec.checkInSelfie,
                                    title: `Check-In ${rec.employeeName}`,
                                    meta: `${formatDateDDMMMYYYY(rec.dateKey)} ${formatTimeHHMM(rec.checkInAt)} · ${rec.checkInLocationLabel}`,
                                  })
                                }
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <img
                                  src={rec.checkInSelfie}
                                  alt={rec.employeeName}
                                  className="h-6 w-6 rounded object-cover"
                                />
                                <span>Lihat</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: KARYAWAN & JABATAN */}
          {section === 'employees' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
                  <button
                    type="button"
                    onClick={() => setEmpSubTab('employees')}
                    className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                      empSubTab === 'employees'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Data Karyawan ({employees.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmpSubTab('positions')}
                    className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                      empSubTab === 'positions'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Master Jabatan ({positions.length})
                  </button>
                </div>

                {empSubTab === 'employees' ? (
                  <button
                    type="button"
                    onClick={openAddEmployee}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Karyawan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openAddPosition}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tambah Jabatan</span>
                  </button>
                )}
              </div>

              {empSubTab === 'employees' ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                          <th className="px-5 py-3.5">Karyawan</th>
                          <th className="px-4 py-3.5">Jabatan</th>
                          <th className="px-4 py-3.5">Peran</th>
                          <th className="px-4 py-3.5">Tgl Bergabung</th>
                          <th className="px-4 py-3.5 text-right">Gaji Harian</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-5 py-3.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {employees.map((emp) => (
                          <tr key={emp.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3">
                                {emp.avatarUrl ? (
                                  <img
                                    src={emp.avatarUrl}
                                    alt={emp.fullName}
                                    referrerPolicy="no-referrer"
                                    className="h-9 w-9 rounded-full border border-slate-200 object-cover"
                                  />
                                ) : (
                                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                                    {emp.fullName.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div>
                                  <p className="font-semibold text-slate-900">{emp.fullName}</p>
                                  <p className="font-mono text-xs text-slate-500">
                                    {emp.employeeCode} · {emp.email}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-800">{emp.positionTitle}</p>
                              <p className="text-xs text-slate-500">{emp.department}</p>
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {emp.role === 'manager' ? 'Manajer' : 'Karyawan'}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                              {formatDateDDMMMYYYY(emp.joinDate)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {formatRupiah(emp.dailyRate)}
                            </td>
                            <td className={`px-4 py-3 font-semibold ${statusTextColor(emp.status)}`}>
                              {emp.status === 'active' ? 'Aktif' : 'Nonaktif'}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditEmployee(emp)}
                                  className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  aria-label={`Edit ${emp.fullName}`}
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                {emp.id !== user.id && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEmployee(emp)}
                                    className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                                    aria-label={`Hapus ${emp.fullName}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="px-5 py-3.5">Nama Jabatan</th>
                        <th className="px-4 py-3.5">Departemen</th>
                        <th className="px-4 py-3.5 text-right">Tarif Gaji Harian</th>
                        <th className="px-5 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {positions.map((pos) => (
                        <tr key={pos.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-semibold text-slate-900">{pos.title}</td>
                          <td className="px-4 py-3.5 text-slate-700">{pos.department}</td>
                          <td className="px-4 py-3.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatRupiah(pos.dailyRate)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditPosition(pos)}
                                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePosition(pos)}
                                className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: HARI & JAM KERJA */}
          {section === 'schedule' && (
            <form onSubmit={handleSaveSchedule} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Pengaturan Hari &amp; Jam Kerja</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Digunakan untuk menentukan status tepat waktu atau terlambat saat karyawan Check-In.
                  </p>
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-800">Hari Kerja Aktif</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                      const active = activeSchedForm.workDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleToggleWorkDay(d)}
                          className={`min-h-[42px] rounded-xl border px-4 py-2 text-sm font-medium transition ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {getDayLabelFromNumber(d)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="sched-in" className="block text-sm font-medium text-slate-700">
                      Jam Masuk
                    </label>
                    <input
                      id="sched-in"
                      type="time"
                      required
                      value={activeSchedForm.checkInTime}
                      onChange={(e) =>
                        setSchedDraft({ ...activeSchedForm, checkInTime: e.target.value })
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sched-out" className="block text-sm font-medium text-slate-700">
                      Jam Pulang
                    </label>
                    <input
                      id="sched-out"
                      type="time"
                      required
                      value={activeSchedForm.checkOutTime}
                      onChange={(e) =>
                        setSchedDraft({ ...activeSchedForm, checkOutTime: e.target.value })
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sched-tol" className="block text-sm font-medium text-slate-700">
                      Toleransi Telat (Menit)
                    </label>
                    <input
                      id="sched-tol"
                      type="number"
                      min={0}
                      max={180}
                      required
                      value={activeSchedForm.lateToleranceMinutes}
                      onChange={(e) =>
                        setSchedDraft({
                          ...activeSchedForm,
                          lateToleranceMinutes: Number(e.target.value),
                        })
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4" />
                    <span>Simpan Jadwal Kerja</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
                <h3 className="text-base font-bold text-slate-900">Daftar Hari Libur</h3>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="date"
                    aria-label="Tanggal libur"
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Keterangan libur"
                    value={newHolidayLabel}
                    onChange={(e) => setNewHolidayLabel(e.target.value)}
                    className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddHoliday}
                    className="min-h-[42px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Tambah
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {activeSchedForm.holidays.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500">Belum ada hari libur terdaftar.</p>
                  ) : (
                    activeSchedForm.holidays.map((h) => (
                      <div key={h.date} className="flex items-center justify-between py-2.5 text-sm">
                        <div>
                          <p className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatDateDDMMMYYYY(h.date)}
                          </p>
                          <p className="text-xs text-slate-600">{h.label}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSchedDraft({
                              ...activeSchedForm,
                              holidays: activeSchedForm.holidays.filter((item) => item.date !== h.date),
                            })
                          }
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </form>
          )}

          {/* SECTION 4: KEHADIRAN & CUTI */}
          {section === 'attendance' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
                  <button
                    type="button"
                    onClick={() => setAttSubTab('attendance')}
                    className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                      attSubTab === 'attendance'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Data Kehadiran ({attendanceLogs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttSubTab('leaves')}
                    className={`min-h-[38px] rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                      attSubTab === 'leaves'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pengajuan Cuti ({leaves.filter((l) => l.status === 'Menunggu').length} Menunggu)
                  </button>
                </div>

                {attSubTab === 'attendance' && (
                  <button
                    type="button"
                    onClick={() => {
                      setManualAttForm({
                        employeeId: employees[0]?.id ?? '',
                        dateKey: getTodayDateKey(),
                        status: 'Hadir',
                        checkInTime: schedule?.checkInTime ?? '08:00',
                        checkOutTime: schedule?.checkOutTime ?? '17:00',
                        notes: 'Dicatat oleh Manajer',
                      });
                      setManualAttModal(true);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Catat Kehadiran Manual</span>
                  </button>
                )}
              </div>

              {attSubTab === 'attendance' ? (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative min-w-[200px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={attSearch}
                        onChange={(e) => setAttSearch(e.target.value)}
                        placeholder="Cari nama atau ID karyawan..."
                        className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <input
                      type="date"
                      aria-label="Filter tanggal kehadiran"
                      value={attDateFilter}
                      onChange={(e) => setAttDateFilter(e.target.value)}
                      className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                    {attDateFilter && (
                      <button
                        type="button"
                        onClick={() => setAttDateFilter('')}
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Reset Tanggal
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-3 pr-4">Tanggal</th>
                          <th className="py-3 pr-4">Karyawan</th>
                          <th className="py-3 pr-4">Check-In</th>
                          <th className="py-3 pr-4">Check-Out</th>
                          <th className="py-3 pr-4">GPS</th>
                          <th className="py-3 pr-4">Status</th>
                          <th className="py-3 text-right">Selfie</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAttendance.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-500">
                              Tidak ada data kehadiran yang cocok.
                            </td>
                          </tr>
                        ) : (
                          filteredAttendance.map((rec) => (
                            <tr key={rec.id} className="hover:bg-slate-50/70">
                              <td className="py-3 pr-4 font-mono font-semibold text-slate-900 tabular-nums">
                                {formatDateDDMMMYYYY(rec.dateKey)}
                              </td>
                              <td className="py-3 pr-4">
                                <p className="font-semibold text-slate-900">{rec.employeeName}</p>
                                <p className="font-mono text-xs text-slate-500">{rec.employeeCode}</p>
                              </td>
                              <td className="py-3 pr-4 font-mono text-slate-800 tabular-nums">
                                {formatTimeHHMM(rec.checkInAt)}
                              </td>
                              <td className="py-3 pr-4 font-mono text-slate-800 tabular-nums">
                                {formatTimeHHMM(rec.checkOutAt)}
                              </td>
                              <td className="max-w-[180px] truncate py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  {rec.checkInLocationLabel}
                                </span>
                              </td>
                              <td className={`py-3 pr-4 font-semibold ${statusTextColor(rec.status)}`}>
                                {rec.status}
                              </td>
                              <td className="py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectSelfie({
                                        src: rec.checkInSelfie,
                                        title: `Check-In · ${rec.employeeName}`,
                                        meta: `${formatDateDDMMMYYYY(rec.dateKey)} ${formatTimeHHMM(rec.checkInAt)} · ${rec.checkInLocationLabel}`,
                                      })
                                    }
                                    className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100"
                                    title="Lihat selfie Check-In"
                                  >
                                    <img
                                      src={rec.checkInSelfie}
                                      alt="In"
                                      className="h-7 w-7 rounded object-cover"
                                    />
                                  </button>
                                  {rec.checkOutSelfie && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setInspectSelfie({
                                          src: rec.checkOutSelfie!,
                                          title: `Check-Out · ${rec.employeeName}`,
                                          meta: `${formatDateDDMMMYYYY(rec.dateKey)} ${formatTimeHHMM(rec.checkOutAt)} · ${rec.checkOutLocationLabel ?? '-'}`,
                                        })
                                      }
                                      className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100"
                                      title="Lihat selfie Check-Out"
                                    >
                                      <img
                                        src={rec.checkOutSelfie}
                                        alt="Out"
                                        className="h-7 w-7 rounded object-cover"
                                      />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap gap-2">
                    {(['ALL', 'Menunggu', 'Disetujui', 'Ditolak'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setLeaveFilter(st)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          leaveFilter === st
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {st === 'ALL' ? 'Semua' : st}
                      </button>
                    ))}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {filteredLeaves.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-500">
                        Tidak ada pengajuan cuti pada filter ini.
                      </p>
                    ) : (
                      filteredLeaves.map((lv) => (
                        <div
                          key={lv.id}
                          className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-bold text-slate-900">{lv.employeeName}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-mono text-xs text-slate-500">{lv.employeeCode}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-semibold text-slate-700">Cuti {lv.leaveType}</span>
                            </div>
                            <p className="font-mono text-xs text-slate-600 tabular-nums">
                              {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)} ({lv.totalDays} hari)
                            </p>
                            <p className="text-sm text-slate-700">{lv.reason}</p>
                            {lv.reviewerNote && (
                              <p className="text-xs text-slate-500">Catatan: {lv.reviewerNote}</p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {lv.status === 'Menunggu' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewNote('');
                                    setLeaveReviewModal({ leave: lv, decision: 'Disetujui' });
                                  }}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewNote('');
                                    setLeaveReviewModal({ leave: lv, decision: 'Ditolak' });
                                  }}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                                >
                                  <X className="h-4 w-4" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            ) : (
                              <span className={`text-sm font-bold ${statusTextColor(lv.status)}`}>
                                {lv.status}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: PAYROLL HARIAN */}
          {section === 'payroll' && (
            <div className="space-y-6">
              <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Payroll Harian ({formatMonthLabel(payrollMonth)})
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Dihitung otomatis dari kehadiran masuk terverifikasi (tarif standar Rp 100.000 / hari masuk).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Pilih periode payroll"
                    value={payrollMonth}
                    onChange={(e) => setPayrollMonth(e.target.value)}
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
                    onClick={handleExportPayrollCsv}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4 text-emerald-600" />
                    <span>Ekspor CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                        <th className="px-5 py-3.5">Karyawan</th>
                        <th className="px-4 py-3.5 text-right">Hari Masuk</th>
                        <th className="px-4 py-3.5 text-right">Tarif/Hari</th>
                        <th className="px-4 py-3.5 text-right">Gaji Pokok</th>
                        <th className="px-4 py-3.5 text-right">Bonus (Rp)</th>
                        <th className="px-4 py-3.5 text-right">Potongan (Rp)</th>
                        <th className="px-4 py-3.5 text-right">Total Gaji</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payrollItems.map((item) => {
                        const edit = payrollEdits[item.employeeId] ?? {
                          bonus: String(item.bonus),
                          deduction: String(item.deduction),
                        };
                        const bonusVal = Number(edit.bonus) || 0;
                        const dedVal = Number(edit.deduction) || 0;
                        const liveTotal = Math.max(0, item.basePay + bonusVal - dedVal);

                        return (
                          <tr key={item.employeeId} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-slate-900">{item.employeeName}</p>
                              <p className="font-mono text-xs text-slate-500">
                                {item.employeeCode} · {item.positionTitle}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {item.daysPresent}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                              {formatRupiah(item.dailyRate)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-slate-800 tabular-nums">
                              {formatRupiah(item.basePay)}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <input
                                type="number"
                                min={0}
                                step={10000}
                                value={edit.bonus}
                                onChange={(e) =>
                                  setPayrollEdits((prev) => ({
                                    ...prev,
                                    [item.employeeId]: { ...edit, bonus: e.target.value },
                                  }))
                                }
                                className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <input
                                type="number"
                                min={0}
                                step={10000}
                                value={edit.deduction}
                                onChange={(e) =>
                                  setPayrollEdits((prev) => ({
                                    ...prev,
                                    [item.employeeId]: { ...edit, deduction: e.target.value },
                                  }))
                                }
                                className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              {formatRupiah(liveTotal)}
                            </td>
                            <td className={`px-4 py-3.5 font-semibold ${statusTextColor(item.status)}`}>
                              {item.status}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSavePayrollRow(item, 'Final')}
                                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Final
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSavePayrollRow(item, 'Dibayar')}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  Bayar
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Inspect Selfie Modal */}
      {inspectSelfie && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <p className="text-sm font-bold text-slate-900">{inspectSelfie.title}</p>
              <button
                type="button"
                onClick={() => setInspectSelfie(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={inspectSelfie.src}
              alt={inspectSelfie.title}
              className="aspect-square w-full object-cover"
            />
            <div className="px-5 py-3.5 font-mono text-xs text-slate-600 tabular-nums">
              {inspectSelfie.meta}
            </div>
          </div>
        </div>
      )}

      {/* Employee Modal */}
      {employeeModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEmployee}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {employeeModal.editing ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEmployeeModal({ open: false, editing: null })}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">ID Karyawan</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(employeeModal.editing)}
                  value={empForm.employeeCode}
                  onChange={(e) => setEmpForm((p) => ({ ...p, employeeCode: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={empForm.fullName}
                  onChange={(e) => setEmpForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={empForm.email}
                  onChange={(e) => setEmpForm((p) => ({ ...p, email: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">No. Telepon</label>
                <input
                  type="text"
                  value={empForm.phone}
                  onChange={(e) => setEmpForm((p) => ({ ...p, phone: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jabatan</label>
                <select
                  required
                  value={empForm.positionId}
                  onChange={(e) => {
                    const pos = positions.find((item) => item.id === e.target.value);
                    setEmpForm((p) => ({
                      ...p,
                      positionId: e.target.value,
                      dailyRate: pos ? String(pos.dailyRate) : p.dailyRate,
                    }));
                  }}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {positions.map((pos) => (
                    <option key={pos.id} value={pos.id}>
                      {pos.title} ({pos.department})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Peran Sistem</label>
                <select
                  value={empForm.role}
                  onChange={(e) => setEmpForm((p) => ({ ...p, role: e.target.value as UserRole }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="employee">Karyawan</option>
                  <option value="manager">Manajer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Gaji Harian (Rp)</label>
                <input
                  type="number"
                  required
                  min={10000}
                  step={5000}
                  value={empForm.dailyRate}
                  onChange={(e) => setEmpForm((p) => ({ ...p, dailyRate: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tanggal Bergabung ({formatDateDDMMMYYYY(empForm.joinDate)})
                </label>
                <input
                  type="date"
                  required
                  value={empForm.joinDate}
                  onChange={(e) => setEmpForm((p) => ({ ...p, joinDate: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {employeeModal.editing ? 'PIN Baru (kosongkan jika tetap)' : 'PIN Login'}
                </label>
                <input
                  type="password"
                  required={!employeeModal.editing}
                  value={empForm.pin}
                  onChange={(e) => setEmpForm((p) => ({ ...p, pin: e.target.value }))}
                  placeholder="Minimal 4 digit"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={empForm.status}
                  onChange={(e) =>
                    setEmpForm((p) => ({ ...p, status: e.target.value as 'active' | 'inactive' }))
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEmployeeModal({ open: false, editing: null })}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Simpan Karyawan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Position Modal */}
      {positionModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSavePosition}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {positionModal.editing ? 'Edit Jabatan' : 'Tambah Jabatan'}
              </h3>
              <button
                type="button"
                onClick={() => setPositionModal({ open: false, editing: null })}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nama Jabatan</label>
                <input
                  type="text"
                  required
                  value={posForm.title}
                  onChange={(e) => setPosForm((p) => ({ ...p, title: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Departemen</label>
                <input
                  type="text"
                  required
                  value={posForm.department}
                  onChange={(e) => setPosForm((p) => ({ ...p, department: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tarif Gaji Harian Standar (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={10000}
                  step={5000}
                  value={posForm.dailyRate}
                  onChange={(e) => setPosForm((p) => ({ ...p, dailyRate: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setPositionModal({ open: false, editing: null })}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Simpan Jabatan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Attendance Modal */}
      {manualAttModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveManualAttendance}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-900">Catat Kehadiran Manual</h3>
              <button
                type="button"
                onClick={() => setManualAttModal(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Karyawan</label>
                <select
                  required
                  value={manualAttForm.employeeId}
                  onChange={(e) => setManualAttForm((p) => ({ ...p, employeeId: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tanggal ({formatDateDDMMMYYYY(manualAttForm.dateKey)})
                  </label>
                  <input
                    type="date"
                    required
                    value={manualAttForm.dateKey}
                    onChange={(e) => setManualAttForm((p) => ({ ...p, dateKey: e.target.value }))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Status</label>
                  <select
                    value={manualAttForm.status}
                    onChange={(e) =>
                      setManualAttForm((p) => ({ ...p, status: e.target.value as AttendanceStatus }))
                    }
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    <option value="Hadir">Hadir (Rp 100.000)</option>
                    <option value="Terlambat">Terlambat (Rp 100.000)</option>
                    <option value="Izin">Izin (Rp 0)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Jam Masuk</label>
                  <input
                    type="time"
                    value={manualAttForm.checkInTime}
                    onChange={(e) => setManualAttForm((p) => ({ ...p, checkInTime: e.target.value }))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Jam Pulang</label>
                  <input
                    type="time"
                    value={manualAttForm.checkOutTime}
                    onChange={(e) => setManualAttForm((p) => ({ ...p, checkOutTime: e.target.value }))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Catatan</label>
                <input
                  type="text"
                  value={manualAttForm.notes}
                  onChange={(e) => setManualAttForm((p) => ({ ...p, notes: e.target.value }))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setManualAttModal(false)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Simpan Kehadiran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Leave Review Modal */}
      {leaveReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmLeaveReview}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {leaveReviewModal.decision === 'Disetujui'
                ? 'Setujui Pengajuan Cuti'
                : 'Tolak Pengajuan Cuti'}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {leaveReviewModal.leave.employeeName} ·{' '}
              <span className="font-mono text-xs">
                {formatDateDDMMMYYYY(leaveReviewModal.leave.startDate)} –{' '}
                {formatDateDDMMMYYYY(leaveReviewModal.leave.endDate)}
              </span>
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">
                Catatan Manajer (Opsional)
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Tambahkan arahan atau alasan persetujuan/penolakan..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setLeaveReviewModal(null)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className={`min-h-[42px] rounded-xl px-5 py-2 text-sm font-semibold text-white ${
                  leaveReviewModal.decision === 'Disetujui'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                Konfirmasi {leaveReviewModal.decision}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
