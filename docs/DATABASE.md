# Database (MongoDB, Mongoose)

MongoDB runs as a **replica set** so that submissions, account removal and other multi-document changes use transactions. All models live in `apps/api/src/models`. Indexes are created by Mongoose at start-up (`syncIndexes` in tests). Schema changes are additive — no production data is deleted.

| Collection (model) | What it stores | Key indexes / rules |
|---|---|---|
| `institutions` | AITR and any other institution | — |
| `departments`, `subjects` | Academic master data | unique `institutionId + code` |
| `users` | All roles. Students carry `student { enrollmentNumber, rollNumber, course, branch, academicYear, semester, section }` | unique `loginId`; unique email; **unique `institutionId + student.enrollmentNumber`** (normalised: trimmed, upper-case, no spaces); `sessionsRevokedAt` signs out every session after a password reset; `removedRegistration` keeps a removed (disputed) account and its records for investigation |
| `studentmasters` | Optional institution student list used to verify self-registration | unique `institutionId + enrollmentNumber` |
| `classrooms` | **Saved academic groups** (course, branch, academic year/session, semester, section, subject, optional room/lab, teacher) | duplicate groups for the same teacher are reused, not recreated; `autoMap` maps matching approved students automatically |
| `enrollments` | Student ↔ group membership | unique `classroomId + studentId` |
| `classsessions` | Recorded lectures (Start / End class) — never counted from tests automatically | `teacherId + startedAt` |
| `questions`, `questionversions` | Question bank with answers, test cases, variables; every edit stores a version | text index; `ownerId + savedToBank + archived` |
| `assessments` | Test with an **immutable question snapshot**, mode (`ASSESSMENT` / `EXAMINATION`), security settings, joining code, leaderboard settings, expected students | **unique joining code** |
| `attempts` | One student's attempt: status, server deadline, per-student variable values (expected answers hidden), counters (tab, full-screen, clipboard, inactivity, watermark, camera…), score, evaluation and publication state | **unique `assessmentId + studentId + attemptNo`** (one seat / attempt per student unless more attempts are allowed) |
| `answers` | Saved answer per question, time spent, inactivity per question, marks, manual override history | unique `attemptId + qIndex` |
| `coderuns`, `coderevisions` | Sandbox runs and meaningful code snapshots (never keystrokes) | `attemptId + qIndex + createdAt` |
| `proctorevents` | Every monitoring / activity event with server time, severity, flag and review status | `assessmentId + at`, `classroomId + at` |
| `reports` | Report download history | — |
| `auditlogs` | Who did what, to which record, when and why | `createdAt` |
| `notifications` | In-app notifications | unique `userId + dedupeKey` |
| `systemsettings` | Institution settings such as engagement-grade weights | unique `key` |
| `sessions` | Login sessions (connect-mongo, 12 h TTL) | TTL |

**Derived, not stored:** academic grade, engagement grade, leaderboards and achievements are computed on request from the records above, so they always match the data (and a re-evaluation updates them automatically).

**Retention:** set by institution policy. Proctoring events and attempts are kept with the assessment; removed registrations keep their attempts until an administrator decides otherwise.
