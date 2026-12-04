export type UserRole = 'employee' | 'manager';

export type AttendanceStatus = 'Hadir' | 'Terlambat' | 'Izin';
export type LeaveType = 'Tahunan' | 'Sakit' | 'Izin';
export type LeaveStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';
export type PayrollStatus = 'Draft' | 'Final' | 'Dibayar';

export interface Position {
  id: string;
  ownerUid: string;
  title: string;
  department: string;
  dailyRate: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Employee {
  id: string;
  ownerUid: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  pinHash: string;
  role: UserRole;
  positionId: string;
  positionTitle: string;
  department: string;
  dailyRate: number;
  joinDate: string; // YYYY-MM-DD
  status: 'active' | 'inactive';
  avatarUrl?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HolidayItem {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface WorkSchedule {
  id: string;
  ownerUid: string;
  workDays: number[]; // 1=Senin .. 7=Minggu
  checkInTime: string; // HH:mm
  checkOutTime: string; // HH:mm
  lateToleranceMinutes: number;
  holidays: HolidayItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  ownerUid: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeEmail: string;
  positionTitle: string;
  dateKey: string; // YYYY-MM-DD
  checkInAt: string;
  checkInSelfie: string;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkInAccuracy?: number | null;
  checkInLocationLabel: string;
  checkOutAt?: string | null;
  checkOutSelfie?: string | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  checkOutAccuracy?: number | null;
  checkOutLocationLabel?: string | null;
  status: AttendanceStatus;
  dailyWageEarned: number;
  notes?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  ownerUid: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeEmail: string;
  positionTitle: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  reviewerUid?: string | null;
  reviewerName?: string | null;
  reviewerNote?: string | null;
  reviewedAt?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PayrollItem {
  id?: string;
  ownerUid?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeEmail: string;
  positionTitle: string;
  department: string;
  periodMonth: string; // YYYY-MM
  daysPresent: number;
  daysLate: number;
  dailyRate: number;
  basePay: number;
  bonus: number;
  deduction: number;
  totalPay: number;
  status: PayrollStatus;
  paidAt: string | null;
}
