# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Identity & Verification**: Every read/write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Workspace & PII Isolation**: Every record (`positions`, `employees`, `workSchedules`, `attendance`, `leaveRequests`, `payrollRecords`) belongs to an `ownerUid`. List and get queries are strictly restricted to `ownerUid == request.auth.uid`, the matched employee (`resource.data.employeeEmail == request.auth.token.email`), or the verified bootstrapped Admin (`cahlosh22@gmail.com`).
3. **Attendance Integrity**: Check-In records cannot reference a non-existent `employeeId` (`exists(/databases/$(database)/documents/employees/$(incoming().employeeId))`). Once `checkOutAt` is set on an attendance record, non-admin users cannot overwrite Check-Out fields (terminal lock).
4. **Leave Approval Gate**: Employees can only create `leaveRequests` with `status == 'Menunggu'` and cannot modify `status`, `reviewerUid`, `reviewerName`, `reviewerNote`, or `reviewedAt`. Only workspace owner/admin can transition a leave request to `Disetujui` or `Ditolak`.
5. **Temporal Integrity & Immutable Ownership**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update; `ownerUid` and `createdAt` remain immutable on update.
6. **Volumetric Bounds**: Every string (`id`, `fullName`, `checkInSelfie <= 80000`, `reason <= 400`) and array (`workDays <= 7`, `holidays <= 30`) is strictly size-bounded.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Read `/employees/emp-1` with `auth: null`.
2. **Unverified Email Spoof**: Write as `email: "cahlosh22@gmail.com"` with `email_verified: false`.
3. **Ghost Field Shadow Create**: Create `/positions/pos-x` adding extra field `isAdmin: true`.
4. **Ghost Field Shadow Update**: Update `/attendance/att-1` adding extra field `overrideWage: 9999999`.
5. **Cross-Tenant PII Read**: Authenticated non-owner (`other@example.com`) attempting `get` on `/employees/emp-1` owned by another `ownerUid`.
6. **Blanket List Scraping**: Attempting `list` query on `/employees` without `where('ownerUid', '==', uid)`.
7. **Self-Approve Leave**: Employee creating `/leaveRequests/lv-x` with `status: 'Disetujui'`.
8. **Employee Leave Status Escalation**: Employee updating `/leaveRequests/lv-1` `affectedKeys: ['status']`.
9. **Terminal Lock Bypass**: Non-admin attempting to overwrite `checkOutAt` / `checkOutSelfie` after `checkOutAt != null`.
10. **ID Poisoning**: Creating `/positions/<1500-char-invalid-id>` or invalid chars (`../admin`).
11. **1MB Selfie Exhaustion**: Creating `/attendance/att-x` with `checkInSelfie` string length > 80000.
12. **Client Timestamp Tampering**: Creating `/employees/emp-x` with backdated `createdAt` instead of `request.time`.
