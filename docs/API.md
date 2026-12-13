# API reference (summary)

Base: `/api`. JSON responses: `{ ok: true, data }` or `{ ok: false, error: { code, message } }`. Cookie session; every non-GET request must send `X-Requested-With: aitr-portal`. Roles: HEAD_ADMIN, ADMIN, TEACHER, STUDENT.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login` (login ID, email or enrollment number) · `POST /auth/logout` · `GET /auth/me` · `POST /auth/register` (one-time student registration: verified against the institution list or pending approval) · `POST /auth/change-password` · `POST /auth/forgot-password` · `POST /auth/reset-password` |
| Admin (Head Admin/Admin) | `GET /admin/overview` · `GET/POST /admin/users` · `PATCH/DELETE /admin/users/:id` · `POST /admin/users/:id/{status,approve,reset-password}` · `GET/POST/PATCH /admin/institutions` · `GET/POST/PATCH/DELETE /admin/departments` · `GET/POST /admin/subjects` · `GET /admin/teacher-stats` · `GET /admin/live-exams` · `GET /admin/audit-logs` · `GET /admin/health` · `GET /admin/students` (student management) · `GET /admin/enrollment/:enrollmentNumber` (conflict lookup) · `POST /admin/students/:id/remove-registration` (reason + confirm; records preserved) · `GET /admin/students/:id/activity` |
| Classrooms (staff) | `GET/POST /classrooms` · `GET/PATCH /classrooms/:id` · `POST /classrooms/:id/archive` · `POST /classrooms/:id/students` · `DELETE /classrooms/:id/students/:studentId` · `POST /classrooms/:id/sessions/start` · `POST /classrooms/sessions/:sid/end` · `PATCH /classrooms/sessions/:sid` (correction with reason) · `GET /classrooms/sessions/active/me` |
| Students (staff) | `GET/POST /students` · `GET /students/template` · `POST /students/import` (preview → `commit=true`) · `PATCH /students/:id` · `POST /students/:id/{status,reset-password}` · `GET /students/:id/profile` · `GET /students/pending` · `POST /students/:id/approve` · `GET/POST /students/master-list` (institution student list, admins) |
| Question bank (staff) | `GET/POST /questions` · `GET/PUT /questions/:id` · `POST /questions/:id/{duplicate,archive,share,save-to-bank}` · `GET /questions/:id/versions` · `POST /questions/images` · `POST /questions/preview-dynamic` · `POST /questions/verify-code` · `GET /questions/import/template` · `POST /questions/import` |
| Assessments (staff) | `GET/POST /assessments` · `GET/PUT/DELETE /assessments/:id` · `POST /assessments/random-pick` · `POST /assessments/:id/{publish,code,duplicate,cancel,preview}` · `GET /assessments/:id/qr` · `GET /assessments/:id/seb-config` |
| Exam (student) | `POST /exam/join` · `GET /exam/attempts/:id` · `POST /exam/attempts/:id/{system-check,start,answers,navigate,fullscreen,events,run,submit,media-token}` · `GET /exam/my/dashboard` · `GET /exam/my/results/:id` · `GET /exam/my/classrooms` · `GET /exam/my/achievements` · `GET /exam/my/report?period&format` (own consolidated report) |
| Live proctoring (staff) | `GET /live/assessments/:id` · `POST /live/assessments/:id/control` (start, pause, resume, extend, announce, close_joining, open_joining, end) · `POST /live/attempts/:id/control` (admit, remove, warn, lock, unlock, extend, force_submit, reopen, allow_reconnect, system_check_exception, camera_exempt, request_camera) · `POST /live/attempts/:id/start` · `GET /live/attempts/:id/{timeline,code-revisions}` · `GET/PATCH /live/incidents` · `POST /live/assessments/:id/media-token` |
| Results (staff) | `GET /results/assessments/:id` · `GET /results/attempts/:id` · `PATCH /results/attempts/:id/answers/:qIndex` · `POST /results/attempts/:id/{review,reevaluate}` · `POST /results/assessments/:id/publish` · `GET /results/assessments/:id/similarity` |
| Reports (staff) | `GET/POST /reports/generate?kind=CLASSROOM|ASSESSMENT|STUDENT|CONSOLIDATED_STUDENT|GRADES|LEADERBOARD|INCIDENTS|TEACHER|INSTITUTION&period=daily|weekly|monthly|semester|custom&format=json|pdf|xlsx|csv` · `GET /reports/history` · `GET /reports/teacher-dashboard` · `GET /reports/analytics` |
| Leaderboard | `GET /leaderboard/assessment/:id` (students: published only, respects hide/anonymise) · `PATCH /leaderboard/assessment/:id/settings` · `GET /leaderboard?period=daily|weekly|monthly|all&classroomId&subject&coding=1` · `GET/PUT /leaderboard/engagement-weights` |
| Notifications | `GET /notifications` · `POST /notifications/read` |

## Socket.IO (path `/socket.io`, session cookie required)
Client → server: `watch_exam(assessmentId)` (staff, authorised per exam) · `join_attempt(attemptId)` (owner only) · `heartbeat`.
Server → teacher room: `row_update`, `student_activity`, `student_joined`, `student_ready`, `student_disconnected`, `student_reconnected`, `question_changed`, `answer_saved`, `inactivity_detected`, `activity_resumed`, `fullscreen_exited`, `fullscreen_restored`, `fullscreen_deadline_started`, `clipboard_attempt`, `tab_switched`, `head_movement_detected`, `gaze_deviation_detected`, `face_missing`, `multiple_faces_detected`, `camera_alert`, `audio_alert`, `screen_share_stopped`, `examination_submitted`, `examination_auto_submitted`, `exam_status`, `camera_available`.
Server → student: `examination_started|paused|resumed|ended`, `teacher_announcement`, `warning_sent`, `examination_locked|unlocked|reopened|submitted`, `deadline_changed`, `admitted`, `removed`, `camera_request`, `system_check_exception`.
Server → user: `notification`. Server → students of an exam: `leaderboard_published`.
Classrooms (`GET /classrooms`) also return group-card statistics; `POST /classrooms` returns the existing group (`existing: true`) instead of creating a duplicate.

## Compiler service (internal, `x-api-key`)
`GET /health` · `POST /v1/batch {language, source, inputs[], timeLimitMs, memoryMb}` · `POST /v1/sql {setup, query}`.

## Media service (Phase 2, path `/media.io`, HMAC token from the portal)
Events: `publish`, `unpublish`, `want`, `signal`, `publishers`, `publisher_up`, `publisher_down`, `ice`.
