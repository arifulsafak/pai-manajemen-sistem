# Security Specification — PAI Management System (Stage 1)

## 1. Data Invariants
1. **Default Deny**: Every path not explicitly matched is denied (`read, write: if false`).
2. **Identity & Verification**: Authenticated writes require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **No Self-Elevation**: Non-admin users creating their own `userProfiles/{uid}` document are forced to `role == 'guru'` and `isActive == false`. No user can update their own `role` or `isActive` (except the bootstrapped admin email `arifulsafak@gmail.com` creating their initial profile).
4. **Active Status Gate**: Disabled accounts (`isActive == false`) cannot read or write school academic data.
5. **School Boundary**: Users can only read/write subcollections matching their assigned `userProfiles/{uid}.schoolId`.
6. **Admin vs Academic Scope**: Admin can manage school identity, academic years, and user profiles. Active Guru & Admin can manage `adminTasks`; future academic score collections (`scores`) will restrict mutations strictly to `guru`.
7. **Immutable Audit Logs**: `auditLogs` are append-only (`create` only); `update` and `delete` are denied for all clients.
8. **Temporal & Key Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt` and `createdBy` are immutable on update; `keys().hasAll(...)` + `keys().hasOnly(...)` block shadow fields.
9. **ID & Payload Bounds**: Every path variable and ID field matches `^[a-zA-Z0-9_\-]+$` with `size() <= 128`, and every string has explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read of `/schools/sdn-3-genteng-wetan`** — must be DENIED.
2. **Self-privilege escalation on `userProfiles/{uid}` create**: `{ role: "admin", isActive: true }` by non-bootstrap email — must be DENIED.
3. **Self-role update on `userProfiles/{uid}` update**: guru changing `role: "guru"` → `"admin"` — must be DENIED.
4. **Email spoofing**: token email equals `arifulsafak@gmail.com` with `email_verified: false` — must be DENIED.
5. **Inactive account access**: user with `isActive: false` listing `academicYears` — must be DENIED.
6. **Shadow field injection on `academicYears` create**: adding ghost field `isVerified: true` — must be DENIED.
7. **ID poisoning**: creating `/schools/sdn-3-genteng-wetan/academicYears/bad..id$%` or 200-char ID — must be DENIED.
8. **Malformed academic year name**: `{ name: "2025-2026" }` (fails `^[0-9]{4}/[0-9]{4}$`) — must be DENIED.
9. **Cross-school query/read**: user with `schoolId: "other-school"` reading `/schools/sdn-3-genteng-wetan/academicYears` — must be DENIED.
10. **Forged client timestamp**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` — must be DENIED.
11. **Audit log tampering**: updating or deleting an existing `auditLogs/{logId}` document — must be DENIED.
12. **Terminal archive mutation**: non-admin (or anyone) overwriting an archived `academicYear` without explicit admin correction path — restricted to `isAdmin()` only; guru write is DENIED.

## 3. Verification
See `firestore.rules.test.ts` and ESLint validation via `@firebase/eslint-plugin-security-rules`.
