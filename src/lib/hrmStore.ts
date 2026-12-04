import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import type {
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  HolidayItem,
  LeaveRequest,
  LeaveType,
  PayrollItem,
  PayrollStatus,
  Position,
  UserRole,
  WorkSchedule,
} from '../types';
import {
  countDaysInclusive,
  getCurrentMonthKey,
  getTodayDateKey,
} from '../utils/format';
import { OperationType, db, handleFirestoreError } from './firebase';

// Volumetric bounds synced with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  EMP_CODE_PATTERN: /^[A-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  MONTH_PATTERN: /^\d{4}-\d{2}$/,
  MAX_NAME: 80,
  MAX_EMAIL: 120,
  MAX_PHONE: 30,
  MAX_SELFIE: 80000,
  MAX_LOCATION: 160,
  MAX_REASON: 400,
  MAX_NOTE: 300,
  MAX_ATTENDANCE_NOTE: 200,
};

export async function hashPinClient(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(pin.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function addDaysToDateKey(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function makeDocId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `${prefix}-${rand}`;
}

export async function seedWorkspaceIfEmpty(firebaseUser: FirebaseUser): Promise<void> {
  const ownerUid = firebaseUser.uid;
  const prefix = ownerUid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'ws';

  let existingSnap;
  try {
    const q = query(collection(db, 'positions'), where('ownerUid', '==', ownerUid));
    existingSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'positions');
  }

  if (!existingSnap.empty) return;

  const today = getTodayDateKey();
  const curMonth = getCurrentMonthKey();
  const defaultPinHash = await hashPinClient('123456');

  const posMgrId = `${prefix}_pos-mgr`;
  const posOpsId = `${prefix}_pos-ops`;
  const posFinId = `${prefix}_pos-fin`;
  const posLogId = `${prefix}_pos-log`;

  const empMgrId = `${prefix}_emp-mgr-1`;
  const emp1Id = `${prefix}_emp-1`;
  const emp2Id = `${prefix}_emp-2`;
  const emp3Id = `${prefix}_emp-3`;

  const schedId = `${prefix}_default`;

  const batch = writeBatch(db);

  // 1. Positions
  const positionsSeed = [
    { id: posMgrId, title: 'Manajer HR & Operasional', department: 'Manajemen', dailyRate: 100000 },
    { id: posOpsId, title: 'Staf Operasional Lapangan', department: 'Operasional', dailyRate: 100000 },
    { id: posFinId, title: 'Staf Administrasi & Keuangan', department: 'Keuangan', dailyRate: 100000 },
    { id: posLogId, title: 'Koordinator Logistik', department: 'Logistik', dailyRate: 100000 },
  ];
  for (const pos of positionsSeed) {
    batch.set(doc(db, 'positions', pos.id), {
      ...pos,
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 2. Employees (Demo Manager + Demo Employee + 2 colleagues)
  const employeesSeed = [
    {
      id: empMgrId,
      ownerUid,
      employeeCode: 'MGR-001',
      fullName: 'Rizky Pratama',
      email: 'manajer@sinarkerja.id',
      phone: '0812-3456-7801',
      pinHash: defaultPinHash,
      role: 'manager',
      positionId: posMgrId,
      positionTitle: 'Manajer HR & Operasional',
      department: 'Manajemen',
      dailyRate: 100000,
      joinDate: '2024-03-15',
      status: 'active',
      avatarUrl: '/src/assets/images/avatar_manager_demo_1796345937128.jpg',
    },
    {
      id: emp1Id,
      ownerUid,
      employeeCode: 'EMP-001',
      fullName: 'Budi Santoso',
      email: 'budi@sinarkerja.id',
      phone: '0813-9876-5401',
      pinHash: defaultPinHash,
      role: 'employee',
      positionId: posOpsId,
      positionTitle: 'Staf Operasional Lapangan',
      department: 'Operasional',
      dailyRate: 100000,
      joinDate: '2025-01-10',
      status: 'active',
      avatarUrl: '/src/assets/images/avatar_employee_demo_1796345937606.jpg',
    },
    {
      id: emp2Id,
      ownerUid,
      employeeCode: 'EMP-002',
      fullName: 'Sari Wijaya',
      email: 'sari@sinarkerja.id',
      phone: '0815-4433-2211',
      pinHash: defaultPinHash,
      role: 'employee',
      positionId: posFinId,
      positionTitle: 'Staf Administrasi & Keuangan',
      department: 'Keuangan',
      dailyRate: 100000,
      joinDate: '2025-04-20',
      status: 'active',
      avatarUrl: '/src/assets/images/avatar_employee_two_1796345937960.jpg',
    },
    {
      id: emp3Id,
      ownerUid,
      employeeCode: 'EMP-003',
      fullName: 'Andi Kurniawan',
      email: 'andi@sinarkerja.id',
      phone: '0817-8899-0012',
      pinHash: defaultPinHash,
      role: 'employee',
      positionId: posLogId,
      positionTitle: 'Koordinator Logistik',
      department: 'Logistik',
      dailyRate: 100000,
      joinDate: '2026-02-02',
      status: 'active',
      avatarUrl: null,
    },
  ];
  for (const emp of employeesSeed) {
    batch.set(doc(db, 'employees', emp.id), {
      ...emp,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Work Schedule
  batch.set(doc(db, 'workSchedules', schedId), {
    id: schedId,
    ownerUid,
    workDays: [1, 2, 3, 4, 5, 6],
    checkInTime: '08:00',
    checkOutTime: '17:00',
    lateToleranceMinutes: 15,
    holidays: [
      { date: '2026-12-25', label: 'Hari Raya Natal' },
      { date: '2027-01-01', label: 'Tahun Baru Masehi' },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 4. Attendance seed (past days for EMP-001 + today Check-In for EMP-002)
  const budiSampleAvatar = '/src/assets/images/avatar_employee_demo_1796345937606.jpg';
  const sariSampleAvatar = '/src/assets/images/avatar_employee_two_1796345937960.jpg';

  const budiDays = [
    { dateKey: '2026-11-13', status: 'Hadir', inTime: '07:54', outTime: '17:05' },
    { dateKey: addDaysToDateKey(today, -3), status: 'Hadir', inTime: '07:52', outTime: '17:04' },
    { dateKey: addDaysToDateKey(today, -2), status: 'Terlambat', inTime: '08:22', outTime: '17:12' },
    { dateKey: addDaysToDateKey(today, -1), status: 'Hadir', inTime: '07:58', outTime: '17:01' },
  ];

  for (const row of budiDays) {
    if (row.dateKey >= today) continue;
    const attId = `${prefix}_att-budi-${row.dateKey}`;
    batch.set(doc(db, 'attendance', attId), {
      id: attId,
      ownerUid,
      employeeId: emp1Id,
      employeeCode: 'EMP-001',
      employeeName: 'Budi Santoso',
      employeeEmail: 'budi@sinarkerja.id',
      positionTitle: 'Staf Operasional Lapangan',
      dateKey: row.dateKey,
      checkInAt: `${row.dateKey}T${row.inTime}:00+07:00`,
      checkInSelfie: budiSampleAvatar,
      checkInLat: -6.2088,
      checkInLng: 106.8456,
      checkInAccuracy: 14,
      checkInLocationLabel: '-6.20880, 106.84560 (Jakarta Pusat)',
      checkOutAt: `${row.dateKey}T${row.outTime}:00+07:00`,
      checkOutSelfie: budiSampleAvatar,
      checkOutLat: -6.2088,
      checkOutLng: 106.8456,
      checkOutAccuracy: 16,
      checkOutLocationLabel: '-6.20880, 106.84560 (Jakarta Pusat)',
      status: row.status,
      dailyWageEarned: 100000,
      notes: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sariTodayId = `${prefix}_att-sari-${today}`;
  batch.set(doc(db, 'attendance', sariTodayId), {
    id: sariTodayId,
    ownerUid,
    employeeId: emp2Id,
    employeeCode: 'EMP-002',
    employeeName: 'Sari Wijaya',
    employeeEmail: 'sari@sinarkerja.id',
    positionTitle: 'Staf Administrasi & Keuangan',
    dateKey: today,
    checkInAt: `${today}T07:55:00+07:00`,
    checkInSelfie: sariSampleAvatar,
    checkInLat: -6.2146,
    checkInLng: 106.8451,
    checkInAccuracy: 12,
    checkInLocationLabel: '-6.21460, 106.84510 (Kantor Pusat)',
    checkOutAt: null,
    checkOutSelfie: null,
    checkOutLat: null,
    checkOutLng: null,
    checkOutAccuracy: null,
    checkOutLocationLabel: null,
    status: 'Hadir',
    dailyWageEarned: 100000,
    notes: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 5. Leave requests (start as Menunggu per create rule)
  const lv1Id = `${prefix}_leave-1`;
  batch.set(doc(db, 'leaveRequests', lv1Id), {
    id: lv1Id,
    ownerUid,
    employeeId: emp2Id,
    employeeCode: 'EMP-002',
    employeeName: 'Sari Wijaya',
    employeeEmail: 'sari@sinarkerja.id',
    positionTitle: 'Staf Administrasi & Keuangan',
    leaveType: 'Tahunan',
    startDate: addDaysToDateKey(today, 4),
    endDate: addDaysToDateKey(today, 5),
    totalDays: 2,
    reason: 'Keperluan acara keluarga di luar kota',
    status: 'Menunggu',
    reviewerUid: null,
    reviewerName: null,
    reviewerNote: null,
    reviewedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const lv2Id = `${prefix}_leave-2`;
  batch.set(doc(db, 'leaveRequests', lv2Id), {
    id: lv2Id,
    ownerUid,
    employeeId: emp1Id,
    employeeCode: 'EMP-001',
    employeeName: 'Budi Santoso',
    employeeEmail: 'budi@sinarkerja.id',
    positionTitle: 'Staf Operasional Lapangan',
    leaveType: 'Izin',
    startDate: '2026-11-18',
    endDate: '2026-11-18',
    totalDays: 1,
    reason: 'Pengurusan dokumen kependudukan',
    status: 'Menunggu',
    reviewerUid: null,
    reviewerName: null,
    reviewerNote: null,
    reviewedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 6. Seed November 2026 paid slip for EMP-001 if current month != 2026-11
  if (curMonth !== '2026-11') {
    const payId = `${prefix}_pay-emp1-2026-11`;
    batch.set(doc(db, 'payrollRecords', payId), {
      id: payId,
      ownerUid,
      employeeId: emp1Id,
      employeeCode: 'EMP-001',
      employeeName: 'Budi Santoso',
      employeeEmail: 'budi@sinarkerja.id',
      periodMonth: '2026-11',
      daysPresent: 1,
      dailyRate: 100000,
      bonus: 0,
      deduction: 0,
      totalPay: 100000,
      status: 'Dibayar',
      paidAt: '2026-12-01T14:00:00+07:00',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    // Transition lv-2 to Disetujui so employee sees an approved sample leave right away
    await updateDoc(doc(db, 'leaveRequests', lv2Id), {
      status: 'Disetujui',
      reviewerUid: ownerUid,
      reviewerName: 'Rizky Pratama',
      reviewerNote: 'Disetujui, harap serahkan tugas lapangan ke Andi sementara.',
      reviewedAt: '2026-11-17T10:15:00+07:00',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'workspace-seed');
  }
}

export async function checkInWithSelfie(
  ownerUid: string,
  employee: Employee,
  schedule: WorkSchedule | null,
  payload: {
    selfieDataUrl: string;
    lat: number | null;
    lng: number | null;
    accuracy: number | null;
    locationLabel: string;
  },
): Promise<void> {
  if (!payload.selfieDataUrl || payload.selfieDataUrl.length > BLUEPRINT_LIMITS.MAX_SELFIE) {
    throw new Error('Ukuran foto selfie melebihi batas atau tidak valid.');
  }
  const todayKey = getTodayDateKey();
  const id = makeDocId('att');
  const now = new Date();
  const nowIso = now.toISOString();

  const checkInTime = schedule?.checkInTime ?? '08:00';
  const tolerance = schedule?.lateToleranceMinutes ?? 15;
  const [schedH, schedM] = checkInTime.split(':').map(Number);
  const cutoff = new Date(now);
  cutoff.setHours(schedH, schedM + tolerance, 0, 0);
  const status: AttendanceStatus = now.getTime() > cutoff.getTime() ? 'Terlambat' : 'Hadir';

  const label = (
    payload.locationLabel ||
    (payload.lat !== null && payload.lng !== null
      ? `${payload.lat.toFixed(5)}, ${payload.lng.toFixed(5)}`
      : 'Lokasi GPS tidak tersedia')
  ).slice(0, BLUEPRINT_LIMITS.MAX_LOCATION);

  try {
    await setDoc(doc(db, 'attendance', id), {
      id,
      ownerUid,
      employeeId: employee.id,
      employeeCode: employee.employeeCode.slice(0, 24),
      employeeName: employee.fullName.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      employeeEmail: employee.email.slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
      positionTitle: employee.positionTitle.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      dateKey: todayKey,
      checkInAt: nowIso.slice(0, 40),
      checkInSelfie: payload.selfieDataUrl,
      checkInLat: payload.lat,
      checkInLng: payload.lng,
      checkInAccuracy: payload.accuracy,
      checkInLocationLabel: label,
      checkOutAt: null,
      checkOutSelfie: null,
      checkOutLat: null,
      checkOutLng: null,
      checkOutAccuracy: null,
      checkOutLocationLabel: null,
      status,
      dailyWageEarned: employee.dailyRate,
      notes: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
  }
}

export async function checkOutWithSelfie(
  attendanceId: string,
  payload: {
    selfieDataUrl: string;
    lat: number | null;
    lng: number | null;
    accuracy: number | null;
    locationLabel: string;
  },
): Promise<void> {
  if (!payload.selfieDataUrl || payload.selfieDataUrl.length > BLUEPRINT_LIMITS.MAX_SELFIE) {
    throw new Error('Ukuran foto selfie melebihi batas atau tidak valid.');
  }
  const nowIso = new Date().toISOString().slice(0, 40);
  const label = (
    payload.locationLabel ||
    (payload.lat !== null && payload.lng !== null
      ? `${payload.lat.toFixed(5)}, ${payload.lng.toFixed(5)}`
      : 'Lokasi GPS tidak tersedia')
  ).slice(0, BLUEPRINT_LIMITS.MAX_LOCATION);

  try {
    await updateDoc(doc(db, 'attendance', attendanceId), {
      checkOutAt: nowIso,
      checkOutSelfie: payload.selfieDataUrl,
      checkOutLat: payload.lat,
      checkOutLng: payload.lng,
      checkOutAccuracy: payload.accuracy,
      checkOutLocationLabel: label,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance/${attendanceId}`);
  }
}

export async function createLeaveRequest(
  ownerUid: string,
  employee: Employee,
  payload: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  },
): Promise<void> {
  const reason = payload.reason.trim().slice(0, BLUEPRINT_LIMITS.MAX_REASON);
  if (reason.length < 4) {
    throw new Error('Alasan cuti wajib diisi minimal 4 karakter.');
  }
  const totalDays = countDaysInclusive(payload.startDate, payload.endDate);
  if (totalDays < 1 || totalDays > 30) {
    throw new Error('Rentang tanggal cuti harus antara 1 hingga 30 hari.');
  }
  const id = makeDocId('leave');
  try {
    await setDoc(doc(db, 'leaveRequests', id), {
      id,
      ownerUid,
      employeeId: employee.id,
      employeeCode: employee.employeeCode.slice(0, 24),
      employeeName: employee.fullName.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      employeeEmail: employee.email.slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
      positionTitle: employee.positionTitle.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      leaveType: payload.leaveType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      totalDays,
      reason,
      status: 'Menunggu',
      reviewerUid: null,
      reviewerName: null,
      reviewerNote: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `leaveRequests/${id}`);
  }
}

export async function reviewLeaveRequest(
  leaveId: string,
  reviewerUid: string,
  reviewerName: string,
  decision: 'Disetujui' | 'Ditolak',
  reviewerNote: string,
): Promise<void> {
  const cleanNote = reviewerNote.trim().slice(0, BLUEPRINT_LIMITS.MAX_NOTE) || null;
  try {
    await updateDoc(doc(db, 'leaveRequests', leaveId), {
      status: decision,
      reviewerUid: reviewerUid.slice(0, 128),
      reviewerName: reviewerName.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      reviewerNote: cleanNote,
      reviewedAt: new Date().toISOString().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leaveRequests/${leaveId}`);
  }
}

export async function savePosition(
  ownerUid: string,
  payload: { title: string; department: string; dailyRate: number },
  editingId?: string,
): Promise<void> {
  const title = payload.title.trim().slice(0, BLUEPRINT_LIMITS.MAX_NAME);
  const department = payload.department.trim().slice(0, BLUEPRINT_LIMITS.MAX_NAME);
  const dailyRate = Math.max(10000, Math.round(payload.dailyRate));
  if (title.length < 2 || department.length < 2) {
    throw new Error('Nama jabatan dan departemen minimal 2 karakter.');
  }

  if (editingId) {
    try {
      await updateDoc(doc(db, 'positions', editingId), {
        title,
        department,
        dailyRate,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `positions/${editingId}`);
    }
    return;
  }

  const id = makeDocId('pos');
  try {
    await setDoc(doc(db, 'positions', id), {
      id,
      ownerUid,
      title,
      department,
      dailyRate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `positions/${id}`);
  }
}

export async function removePosition(positionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'positions', positionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `positions/${positionId}`);
  }
}

export async function saveEmployee(
  ownerUid: string,
  payload: {
    employeeCode: string;
    fullName: string;
    email: string;
    phone: string;
    pin: string;
    role: UserRole;
    positionId: string;
    dailyRate: number;
    joinDate: string;
    status: 'active' | 'inactive';
  },
  positions: Position[],
  editingEmployee?: Employee | null,
): Promise<void> {
  const pos = positions.find((p) => p.id === payload.positionId);
  if (!pos) throw new Error('Jabatan yang dipilih tidak valid.');

  const fullName = payload.fullName.trim().slice(0, BLUEPRINT_LIMITS.MAX_NAME);
  const email = payload.email.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL);
  const phone = (payload.phone.trim() || '-').slice(0, BLUEPRINT_LIMITS.MAX_PHONE);
  const dailyRate = Math.max(10000, Math.round(payload.dailyRate));
  if (fullName.length < 2 || !email.includes('@')) {
    throw new Error('Nama lengkap dan email wajib diisi dengan benar.');
  }
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(payload.joinDate)) {
    throw new Error('Format tanggal bergabung tidak valid.');
  }

  if (editingEmployee) {
    const pinHash =
      payload.pin.trim().length >= 4
        ? await hashPinClient(payload.pin.trim())
        : editingEmployee.pinHash;

    try {
      await updateDoc(doc(db, 'employees', editingEmployee.id), {
        fullName,
        email,
        phone,
        pinHash,
        role: payload.role,
        positionId: pos.id,
        positionTitle: pos.title.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
        department: pos.department.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
        dailyRate,
        joinDate: payload.joinDate,
        status: payload.status,
        avatarUrl: editingEmployee.avatarUrl ?? null,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `employees/${editingEmployee.id}`);
    }
    return;
  }

  const employeeCode = payload.employeeCode.trim().toUpperCase().slice(0, 24);
  if (!BLUEPRINT_LIMITS.EMP_CODE_PATTERN.test(employeeCode)) {
    throw new Error('ID Karyawan hanya boleh huruf kapital, angka, garis bawah, atau strip.');
  }
  if (payload.pin.trim().length < 4) {
    throw new Error('PIN akses minimal 4 karakter.');
  }

  const pinHash = await hashPinClient(payload.pin.trim());
  const id = makeDocId('emp');
  try {
    await setDoc(doc(db, 'employees', id), {
      id,
      ownerUid,
      employeeCode,
      fullName,
      email,
      phone,
      pinHash,
      role: payload.role,
      positionId: pos.id,
      positionTitle: pos.title.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      department: pos.department.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      dailyRate,
      joinDate: payload.joinDate,
      status: payload.status,
      avatarUrl: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `employees/${id}`);
  }
}

export async function removeEmployee(employeeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', employeeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `employees/${employeeId}`);
  }
}

export async function saveWorkSchedule(
  scheduleId: string,
  payload: {
    workDays: number[];
    checkInTime: string;
    checkOutTime: string;
    lateToleranceMinutes: number;
    holidays: HolidayItem[];
  },
): Promise<void> {
  if (payload.workDays.length === 0 || payload.workDays.length > 7) {
    throw new Error('Pilih minimal 1 hari kerja.');
  }
  if (
    !BLUEPRINT_LIMITS.TIME_PATTERN.test(payload.checkInTime) ||
    !BLUEPRINT_LIMITS.TIME_PATTERN.test(payload.checkOutTime)
  ) {
    throw new Error('Format jam kerja harus HH:MM.');
  }
  const tol = Math.max(0, Math.min(180, Math.round(payload.lateToleranceMinutes)));
  const holidays = payload.holidays
    .filter((h) => BLUEPRINT_LIMITS.DATE_PATTERN.test(h.date) && h.label.trim().length > 0)
    .slice(0, 30)
    .map((h) => ({ date: h.date, label: h.label.trim().slice(0, 80) }));

  try {
    await updateDoc(doc(db, 'workSchedules', scheduleId), {
      workDays: payload.workDays,
      checkInTime: payload.checkInTime,
      checkOutTime: payload.checkOutTime,
      lateToleranceMinutes: tol,
      holidays,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workSchedules/${scheduleId}`);
  }
}

export async function recordManualAttendance(
  ownerUid: string,
  employee: Employee,
  payload: {
    dateKey: string;
    status: AttendanceStatus;
    checkInTime: string;
    checkOutTime: string;
    notes: string;
  },
  existingRecord?: AttendanceRecord,
): Promise<void> {
  const wage = payload.status === 'Izin' ? 0 : employee.dailyRate;
  const notes = payload.notes.trim().slice(0, BLUEPRINT_LIMITS.MAX_ATTENDANCE_NOTE) || null;
  const checkInAt = `${payload.dateKey}T${payload.checkInTime}:00+07:00`;
  const checkOutAt = `${payload.dateKey}T${payload.checkOutTime}:00+07:00`;

  if (existingRecord) {
    try {
      await updateDoc(doc(db, 'attendance', existingRecord.id), {
        status: payload.status,
        dailyWageEarned: wage,
        notes,
        checkInAt,
        checkOutAt,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${existingRecord.id}`);
    }
    return;
  }

  const id = makeDocId('att');
  const fallbackSelfie = employee.avatarUrl || '/src/assets/images/avatar_employee_demo_1796345937606.jpg';
  try {
    await setDoc(doc(db, 'attendance', id), {
      id,
      ownerUid,
      employeeId: employee.id,
      employeeCode: employee.employeeCode.slice(0, 24),
      employeeName: employee.fullName.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      employeeEmail: employee.email.slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
      positionTitle: employee.positionTitle.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      dateKey: payload.dateKey,
      checkInAt,
      checkInSelfie: fallbackSelfie,
      checkInLat: null,
      checkInLng: null,
      checkInAccuracy: null,
      checkInLocationLabel: 'Input Manajemen Backoffice',
      checkOutAt,
      checkOutSelfie: fallbackSelfie,
      checkOutLat: null,
      checkOutLng: null,
      checkOutAccuracy: null,
      checkOutLocationLabel: 'Input Manajemen Backoffice',
      status: payload.status,
      dailyWageEarned: wage,
      notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
  }
}

export async function savePayrollRecord(
  ownerUid: string,
  employee: Employee,
  periodMonth: string,
  daysPresent: number,
  basePay: number,
  bonus: number,
  deduction: number,
  status: PayrollStatus,
  existingId?: string,
): Promise<void> {
  const cleanBonus = Math.max(0, Math.round(bonus));
  const cleanDeduction = Math.max(0, Math.round(deduction));
  const totalPay = Math.max(0, basePay + cleanBonus - cleanDeduction);
  const paidAt = status === 'Dibayar' ? new Date().toISOString().slice(0, 40) : null;

  if (existingId) {
    try {
      await updateDoc(doc(db, 'payrollRecords', existingId), {
        daysPresent,
        dailyRate: employee.dailyRate,
        bonus: cleanBonus,
        deduction: cleanDeduction,
        totalPay,
        status,
        paidAt,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payrollRecords/${existingId}`);
    }
    return;
  }

  const id = `${ownerUid.slice(0, 10)}_pay-${employee.employeeCode}-${periodMonth}`;
  try {
    await setDoc(doc(db, 'payrollRecords', id), {
      id,
      ownerUid,
      employeeId: employee.id,
      employeeCode: employee.employeeCode.slice(0, 24),
      employeeName: employee.fullName.slice(0, BLUEPRINT_LIMITS.MAX_NAME),
      employeeEmail: employee.email.slice(0, BLUEPRINT_LIMITS.MAX_EMAIL),
      periodMonth,
      daysPresent,
      dailyRate: employee.dailyRate,
      bonus: cleanBonus,
      deduction: cleanDeduction,
      totalPay,
      status,
      paidAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payrollRecords/${id}`);
  }
}

export function computePayrollItems(
  employees: Employee[],
  attendance: AttendanceRecord[],
  payrollRecords: PayrollItem[],
  periodMonth: string,
): PayrollItem[] {
  return employees
    .filter((e) => e.status === 'active')
    .map((emp) => {
      const monthAtt = attendance.filter(
        (a) =>
          a.employeeId === emp.id &&
          a.dateKey.startsWith(periodMonth) &&
          (a.status === 'Hadir' || a.status === 'Terlambat'),
      );
      const daysPresent = monthAtt.length;
      const daysLate = monthAtt.filter((a) => a.status === 'Terlambat').length;
      const basePay = monthAtt.reduce((sum, a) => sum + (a.dailyWageEarned ?? emp.dailyRate), 0);

      const saved = payrollRecords.find(
        (p) => p.employeeId === emp.id && p.periodMonth === periodMonth,
      );
      const bonus = saved?.bonus ?? 0;
      const deduction = saved?.deduction ?? 0;
      const totalPay = Math.max(0, basePay + bonus - deduction);

      return {
        id: saved?.id,
        ownerUid: emp.ownerUid,
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.fullName,
        employeeEmail: emp.email,
        positionTitle: emp.positionTitle,
        department: emp.department,
        periodMonth,
        daysPresent,
        daysLate,
        dailyRate: emp.dailyRate,
        basePay,
        bonus,
        deduction,
        totalPay,
        status: saved?.status ?? 'Draft',
        paidAt: saved?.paidAt ?? null,
      };
    });
}
