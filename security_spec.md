# EnglishLab Security Specification (Phase 0)

## 1. Core Data Invariants
1. **Student Isolation**: A student can ONLY read and write their own `studentProgress`, `errorBank`, and personal `student_report` archive entries (`studentUid == request.auth.uid`). A student can NEVER read another student's grades, scores, or error bank.
2. **Student Scope**: A student can ONLY read `subjects` and `lessons` matching their registered `year` and `semester` (plus `kind == "story"` from an easier year `user.year - 1` when reviewing).
3. **Doctor Scope**: A doctor can ONLY read and write `subjects`, `lessons`, and `archive` entries for their assigned `year` and `subjectId` (`doctorUid == request.auth.uid` or `subjectId in doctor.assignedSubjectIds`).
4. **Admin Scope**: Only verified administrators (`/admins/{uid}` or verified primary admin email) can access all years/subjects, assign roles, lock archive semesters, delete archive records, or edit `systemSettings`.
5. **No Client Secret Exposure**: `systemSettings` never permits a `geminiApiKey` or `apiKey` shadow field; Gemini keys live strictly in server-side `process.env`.
6. **Lightweight Speech Storage**: `lastTranscript` in `studentProgress` and `archive` is strictly bounded (`<= 1000` chars) with no audio blobs stored in Firestore.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Role Self-Escalation**: Student creates `/users/{uid}` with `role: "admin"` -> **DENIED**.
2. **Student Role Tampering**: Student updates `/users/{uid}` changing `role` to `"doctor"` or `year` without admin -> **DENIED**.
3. **Cross-Student Grade Snooping**: Student A queries or reads `/studentProgress/{progressId}` where `studentUid == "stu_b"` -> **DENIED**.
4. **Cross-Student Error Bank Tampering**: Student A writes `/errorBank/{id}` with `studentUid: "stu_b"` -> **DENIED**.
5. **Doctor Cross-Subject Write**: Doctor 1 creates `/lessons/{id}` for a `subjectId` not assigned to them -> **DENIED**.
6. **Doctor Admin Settings Write**: Doctor tries updating `/systemSettings/gemini` -> **DENIED**.
7. **Shadow Field Injection (Secret Leak)**: Any user attempts to write `geminiApiKey: "AIza..."` in `/systemSettings/gemini` -> **DENIED** via `keys().hasOnly(...)`.
8. **ID Poisoning**: Creating `/lessons/{1500_char_id}` -> **DENIED** by `isValidId()`.
9. **Denial of Wallet Payload**: Creating `/studentProgress/{id}` with `lastTranscript` > 1000 chars -> **DENIED**.
10. **Blanket Unauthenticated Read**: Unauthenticated client reads `/users/{uid}` or `/studentProgress/{id}` -> **DENIED**.
11. **Unverified Admin Email Spoof**: User with `email: "nabilalzuraigy@gmail.com"` but `email_verified: false` attempts admin write -> **DENIED**.
12. **Terminal Archive Lock Bypass**: Doctor attempts updating an archive entry when `lockedReadOnly == true` -> **DENIED**.
