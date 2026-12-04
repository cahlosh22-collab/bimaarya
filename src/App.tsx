import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import type {
  AttendanceRecord,
  Employee,
  LeaveRequest,
  PayrollItem,
  Position,
  WorkSchedule,
} from './types';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from './lib/firebase';
import { seedWorkspaceIfEmpty } from './lib/hrmStore';
import { BackofficePanel } from './components/BackofficePanel';
import { EmployeePWA } from './components/EmployeePWA';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [activeEmployeeId, setActiveEmployeeId] = useState<string | null>(null);
  const [portal, setPortal] = useState<'employee' | 'backoffice'>('employee');

  const [positions, setPositions] = useState<Position[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [schedule, setSchedule] = useState<WorkSchedule | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<PayrollItem[]>([]);

  // 1. Track Firebase Auth readiness
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthLoading(false);
      if (!u) {
        setWorkspaceError(null);
        setActiveEmployeeId(null);
        setPositions([]);
        setEmployees([]);
        setSchedule(null);
        setAttendance([]);
        setLeaves([]);
        setPayrollRecords([]);
      }
    });
    return () => unsub();
  }, []);

  // 2. Seed initial workspace if empty, then attach real-time onSnapshot listeners
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    let cancelled = false;
    const unsubscribers: (() => void)[] = [];
    const uid = firebaseUser.uid;

    const captureSnapshotError = (err: unknown, path: string) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (!cancelled) {
          const msg = wrapped instanceof Error ? wrapped.message : String(wrapped);
          try {
            const parsed = JSON.parse(msg) as { error?: string };
            setWorkspaceError(parsed.error || 'Gagal menyinkronkan data Cloud Firestore.');
          } catch {
            setWorkspaceError(msg);
          }
        }
      }
    };

    async function initRealtimeWorkspace() {
      setWorkspaceLoading(true);
      setWorkspaceError(null);
      try {
        await seedWorkspaceIfEmpty(firebaseUser!);
        if (cancelled) return;

        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'positions'), where('ownerUid', '==', uid)),
            (snap) => {
              setPositions(
                snap.docs
                  .map((d) => d.data() as Position)
                  .sort((a, b) => a.title.localeCompare(b.title)),
              );
            },
            (err) => captureSnapshotError(err, 'positions'),
          ),
        );

        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'employees'), where('ownerUid', '==', uid)),
            (snap) => {
              setEmployees(
                snap.docs
                  .map((d) => d.data() as Employee)
                  .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode)),
              );
            },
            (err) => captureSnapshotError(err, 'employees'),
          ),
        );

        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'workSchedules'), where('ownerUid', '==', uid)),
            (snap) => {
              const first = snap.docs[0]?.data() as WorkSchedule | undefined;
              setSchedule(first ?? null);
            },
            (err) => captureSnapshotError(err, 'workSchedules'),
          ),
        );

        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'attendance'), where('ownerUid', '==', uid)),
            (snap) => {
              setAttendance(snap.docs.map((d) => d.data() as AttendanceRecord));
            },
            (err) => captureSnapshotError(err, 'attendance'),
          ),
        );

        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'leaveRequests'), where('ownerUid', '==', uid)),
            (snap) => {
              setLeaves(snap.docs.map((d) => d.data() as LeaveRequest));
            },
            (err) => captureSnapshotError(err, 'leaveRequests'),
          ),
        );

        unsubscribers.push(
          onSnapshot(
            query(collection(db, 'payrollRecords'), where('ownerUid', '==', uid)),
            (snap) => {
              setPayrollRecords(snap.docs.map((d) => d.data() as PayrollItem));
            },
            (err) => captureSnapshotError(err, 'payrollRecords'),
          ),
        );
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Gagal menyiapkan workspace Firestore.';
          try {
            const parsed = JSON.parse(msg) as { error?: string };
            setWorkspaceError(parsed.error || msg);
          } catch {
            setWorkspaceError(msg);
          }
        }
      } finally {
        if (!cancelled) setWorkspaceLoading(false);
      }
    }

    initRealtimeWorkspace();

    return () => {
      cancelled = true;
      unsubscribers.forEach((u) => u());
    };
  }, [firebaseUser, retryTick]);

  const activeUser = employees.find((e) => e.id === activeEmployeeId) ?? null;

  const handleGoogleSignIn = async () => {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  };

  const handleGoogleSignOut = async () => {
    setActiveEmployeeId(null);
    await signOut(auth);
  };

  const handleSelectEmployee = (emp: Employee) => {
    setActiveEmployeeId(emp.id);
    setPortal(emp.role === 'manager' ? 'backoffice' : 'employee');
  };

  const handleLogoutRole = () => {
    setActiveEmployeeId(null);
    setPortal('employee');
  };

  return (
    <>
      {!firebaseUser || !activeUser ? (
        <LoginView
          firebaseUser={firebaseUser}
          authLoading={authLoading}
          workspaceLoading={workspaceLoading}
          workspaceError={workspaceError}
          employees={employees}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onRetryWorkspace={() => setRetryTick((t) => t + 1)}
          onSelectUser={handleSelectEmployee}
        />
      ) : portal === 'backoffice' && activeUser.role === 'manager' ? (
        <BackofficePanel
          ownerUid={firebaseUser.uid}
          user={activeUser}
          employees={employees}
          positions={positions}
          schedule={schedule}
          attendanceLogs={attendance}
          leaves={leaves}
          payrollRecords={payrollRecords}
          onLogout={handleLogoutRole}
          onSwitchToEmployeePWA={() => setPortal('employee')}
        />
      ) : (
        <EmployeePWA
          ownerUid={firebaseUser.uid}
          user={activeUser}
          employees={employees}
          schedule={schedule}
          allAttendance={attendance}
          allLeaves={leaves}
          allPayrollRecords={payrollRecords}
          onLogout={handleLogoutRole}
          onSwitchToBackoffice={() => {
            if (activeUser.role === 'manager') setPortal('backoffice');
          }}
        />
      )}
      <OfflineIndicator />
    </>
  );
}
