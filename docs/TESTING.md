# Testing

Last full run: 4 Dec 2026 in the build environment (MongoDB 7 replica set, Redis 7, Docker sandbox, Chrome). **API: 69 / 69 passed. Browser: 30 / 30 passed** (incl. demo logins, grouped sidebar and light/dark theme).

## 1. API end-to-end suites — `apps/api/tests` (Vitest) — **69 / 69 passed**

### 1a. `master-spec.test.ts` — 20 tests (new)
Saved groups reused instead of duplicated · registration without a list waits for approval and cannot log in · teacher approves → mapped into the group · uploaded institution list verifies and maps at once, mismatched details wait · duplicate enrollment refused with the spec message · login with enrollment number · Assessment mode forces camera/SEB off, Examination mode keeps them · live room data has join time, enrollment no., teacher, room, expected count · watermark removal recorded as a review flag · tab switch sets the short `away` window · one-way navigation refused going back · answer keys hidden while classmates write, shown after the exam ends · leaderboard ties 1, 1, 3 and flags never change rank · students see published leaderboard, anonymise and hide work · academic + engagement grades on results · combined leaderboards · grade trend and achievements · consolidated student, grade and leaderboard reports, student's own PDF, students blocked from staff reports · password reset signs the student out and forces a new password · incorrect registration removal keeps records, signs out, releases the number, genuine student registers fresh, audited.

### 1b. `e2e.flow.test.ts` — 49 tests
Real server components: MongoDB transactions, BullMQ jobs, Socket.IO, the compiler service and its Docker sandbox.
1. Auth & roles: bad password, missing CSRF header, Head Admin creates Admin/Teacher with temp passwords, role hierarchy, forced password change, lockout after 5 failures.
2. Classroom & students: create, start class, add student, CSV bulk upload with preview/validation/duplicates, self-registration, students blocked from staff APIs.
3. Question bank: missing-answer rejection, image upload (+ non-image rejected), 7 question types, variable question + preview (answers checked against the formula), Excel template import with row validation, version history, on-the-spot question saved later.
4. Assessments: security dependency validation, publish → code `AITR####` + QR, teacher socket authorisation (student refused).
5. Student attempt: wrong code, not-enrolled student, waiting room, cannot start before teacher, teacher starts, **no answer keys / hidden tests / formulas leak**, different numbers per student (stable on reload), autosave, sandbox runs (pass, custom input, compile error, wrong language), copy-paste + tab-switch + inactivity counters and live socket events.
6. **Full-screen rule:** exit locks answering and navigation, return within time restores (flag kept), exit without return → `AUTO_SUBMITTED / FULLSCREEN_VIOLATION` by the server job after 10 s, late return / duplicate submit / later edits refused, exactly one auto-submit event, saved answers evaluated.
7. Teacher controls: warning delivered over socket, force submit needs reason + audit, reopen with history, evaluation of every type correct (`[1,1,2,1,4,0,2,2,1]`).
8. Results: manual marks capped, approve, publish, student sees only own result, INSTANT mode, **time-up auto-submit**.
9. Reports: weekly classroom figures, time per question per student, PDF/Excel (sheet names)/CSV downloads, incident review, dashboards.
10. Isolation: other institution's admin and other teacher get 404; second student login invalidates the first.

## 2. Browser end-to-end suites — `e2e/tests` (Playwright, Chrome) — **24 / 24 passed**

### 2a. `hall.spec.ts` — Animated Virtual Examination Hall (4 tests, new)
60 students self-register (institution list → verified → mapped into the saved group) and log in with their enrollment numbers · empty hall shows board with the real code, teacher's desk, 60 empty seats · students join with the real code and the counter rises one by one without refresh (screenshots 0/60, 18/60, 58/60) · seat 1 = first joiner, "Just joined" glow, joining notifications · a reconnecting student keeps the same seat · teacher starts; real events turn desks orange (tab switch), yellow ("Idle 2m"), red ("Back in Ns"), grey (offline, from a real browser tab closing), blue (submitted) · server turns the red desk purple after 10 s · status pills filter · clicking a desk opens the two-column panel with metrics and timeline, which updates live; the panel's warning is delivered · ending the exam closes every laptop and the leaderboard follows the 1, 1, 3 rule.

### 2b. `zz-auth.spec.ts` — registration and recovery (3 tests, new)
Contact Admin link · admin-assisted forgot-password text · QR/joining link → login → registration keeps the code · pending approval · duplicate enrollment message with Contact Admin · admin student management search · enrollment recovery: temporary password, removal needs reason + confirmation, removed record kept · genuine student registers with the released number, teacher approves (auto-mapped) and signing in with the enrollment number goes straight into the waiting room.

### 2c. `zz-shell`, `zz-hall`, `zz-shots` (7 tests)
Dashboards for all roles, saved groups, wizard, leaderboard podium, analytics, student grades, landing page hall preview (screenshots).

### 2d. `full-workflow.spec.ts` (10 tests)
1. Landing page: both logos, sections, no pricing/payment words.
2. Head Admin creates a teacher in the UI; teacher forced to change temp password.
3. Teacher creates classroom, starts class, adds a student, uploads CSV of 2 students.
4. Question with answer + image; variable question with 5-student preview.
5. 5-step wizard: on-the-spot question + bank questions, Strict preset, publish → code + QR.
6. Two students join; system check; teacher starts from the live command centre; real browser full screen; autosave; **Ctrl+V blocked with the exact warning text and the teacher feed shows it**; teacher warning appears on the student screen; full-screen exit → overlay + countdown on student **and** teacher; return within time; exit again → **“Examination Automatically Submitted”** after 10 s; the student's desk in the live hall turns red with "Back in Ns" and then purple "Auto-submitted"; **personal watermark with the right name and roll number, re-created when deleted and reported to the teacher**; second student submits normally.
7. Coding question typed in Monaco → sample test PASSED in the real sandbox; paste in Monaco blocked.
8. Teacher review → approve → publish; student sees score; student redirected away from teacher pages.
9. Reports: weekly preview + PDF, Excel, CSV downloads.
10. Admin: system health, audit log (teacher warning recorded), analytics.

Bugs found and fixed by these runs: BullMQ job IDs, queue cross-talk between databases, ObjectId handling in staff loaders, code-editor cursor jump while typing, answers typed during navigation landing on the previous question, report tables too wide for portrait pages.

## 3. Compiler sandbox checks
Python, C, C++, Java, JavaScript, SQL correct output; time limit → `TIME_LIMIT`; 1e9 list → `MEMORY_LIMIT`; compile error reported; outbound network blocked; read-only filesystem; runs as uid 65534; fork bomb contained.

## Not validated here (needs AITR hardware / trial)
- Camera AI accuracy (no camera in the build environment; the model file must be fetched on the server), live camera and screen view across real networks, real Safe Exam Browser, self-hosted Judge0, load test with 50–100 concurrent students on the chosen VPS.

## Run
```bash
cd apps/api && npm test
scripts/dev-restart.sh --reseed --build && cd e2e && npx playwright test
```


## Responsive audit (no horizontal scrolling)
`cd e2e && node audit-overflow.mjs` signs in as the demo admin, teacher and student and opens every main page at 768, 1024, 1280, 1366, 1440, 1536 and 1920 px wide. For each page it checks `document.documentElement.scrollWidth <= window.innerWidth` and names any element that sticks out. Last run: **0 findings**. Add `--shots` to save screenshots.
