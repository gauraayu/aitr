# Security and student privacy

## Accounts and access
- Passwords hashed with bcrypt (cost 12); policy: 8+ characters with letters and numbers.
- Session cookies: `httpOnly`, `SameSite=Lax`, `Secure` in production; sessions stored in MongoDB, 12 h rolling.
- Login rate limit + account lock after 5 failed attempts (15 min). Nginx adds a per-IP login limit.
- Temporary passwords for teacher/admin-created accounts; first sign-in forces a password change.
- **Multiple-session detection:** a new student sign-in invalidates the older session; during a running exam this is flagged.
- Demo accounts exist only when `ENABLE_DEMO_ACCOUNTS=true` **and** `NODE_ENV` is not `production`; at startup they are deactivated otherwise.
- **CSRF:** every state-changing request needs the `X-Requested-With: aitr-portal` header (cross-site forms cannot send it; CORS blocks foreign origins).
- **RBAC on the server:** every route checks role; teachers only see their own classrooms/assessments; admins are scoped to their institution; Head Admin may cross institutions. Tested: cross-institution and cross-teacher access returns 404.
- Every admin/teacher action (user changes, warnings, force submit, reopen, marks changes, report generation) is written to the audit log with user, time and reason.

## Examination integrity
- Answer keys, hidden test cases, formulas and per-student expected values are **never** sent to students (tested).
- Server-authoritative timers; full-screen deadline enforced by a BullMQ job **and** a database sweeper (works even if Redis restarts or the browser closes).
- Submission in a MongoDB transaction with a conditional update → no duplicate submissions; no answer changes after submission.
- State machine checks every transition (waiting → ready → in progress → locked → submitted/auto-submitted → reopened).
- Rate limits on joining (code guessing), autosave, events and code runs.
- A disconnect is recorded as a connection issue, never as a full-screen violation.

## Code execution (compiler server)
- Separate service with its own API key; never runs code in the portal process.
- Each run: new Docker container, `--network none`, read-only root, tmpfs `/tmp`, non-root user 65534, all capabilities dropped, `no-new-privileges`, memory + swap limit, 1 CPU, 128 PIDs, file-size limit, time limit, output truncation, a concurrency queue.
- No database credentials or secrets inside the sandbox. Verified: no network, read-only filesystem, fork bombs contained.
- `local-unsafe` backend is for development only and refuses to run when `NODE_ENV=production`.

## Uploads
- Images only (PNG/JPG/WEBP/GIF), 3 MB, random file names, magic-byte check. CSV exports guard against formula injection.

## Privacy
- Students see, before starting, exactly what is monitored (camera, microphone, screen, full-screen rule, auto-submit).
- Camera AI runs **on the student's device**; only summarised events (direction, duration, confidence) are sent. No continuous recording; no emotion or personality analysis; no keystroke logging.
- Monitoring only during an active attempt; camera, microphone and screen capture stop when the exam ends.
- Detected events are **review flags**; only a teacher can mark a "confirmed policy violation". Marks are never reduced automatically.
- Proctoring data is kept separate from academic marks in reports.
- Retention: set a MongoDB TTL index or a scheduled cleanup on `proctorevents`/`coderevisions` per institutional policy.

## Deployment checklist
- [ ] Strong `SESSION_SECRET`, `COMPILER_API_KEY`, `MEDIA_SHARED_SECRET`
- [ ] `NODE_ENV=production`, `COOKIE_SECURE=true`, `ENABLE_DEMO_ACCOUNTS=false`
- [ ] HTTPS only (Nginx config redirects HTTP)
- [ ] Compiler port reachable only from the portal server
- [ ] MongoDB/Redis not exposed to the internet
- [ ] Daily backups

## Added with the master-spec update (Dec 2026)
- **Enrollment identity:** one account per institution + enrollment number (normalised, unique index). Duplicate registration shows the institution's recovery message; it never reveals who owns the number.
- **Admin recovery:** password resets create a temporary password, set `sessionsRevokedAt` (every existing session is signed out on its next request) and force a new password. Administrators can never see passwords.
- **Incorrect registration removal:** transaction-safe, needs a reason and an explicit confirmation, revokes sessions, releases enrollment / roll number / login ID / email, and keeps the removed account's attempts for investigation — records are never moved to another student. Audited as `REGISTRATION_REMOVED`.
- **Watermark:** a browser watermark cannot stop phone photos, cropping or screen capture tools. It makes leaked questions traceable and is re-created if removed; removal attempts are logged as review flags only.
- **Answer keys** and explanations stay hidden from a submitted student while classmates are still writing the same examination.
- **Regular assessments never request camera/microphone** — the server switches those settings off in Assessment mode.
- **Rate limits** (per IP): 30 logins / 15 min, 20 registrations / hour, 10 password-reset requests / 15 min; exam-code guessing and code runs are rate-limited per user. `LOGIN_RATE_LIMIT` / `REGISTER_RATE_LIMIT` may be raised only for automated testing.
