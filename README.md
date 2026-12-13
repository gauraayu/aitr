# Smart Assessment & Live Proctoring Portal
**Acropolis Institute of Technology and Research (AITR) × Geeks of Gurukul**
*Smart Assessments. Secure Examinations. Better Academic Insights.*

A complete, self-hosted assessment and live proctoring platform built with **Next.js** and **MongoDB**. Its main feature is the **Animated Virtual Examination Hall**: the teacher sees an illustrated classroom (board, teacher's desk, rows of wooden desks with a centre aisle) and every student who joins with the examination code walks in and sits at the next desk, with a live status (writing, idle, tab switched, full-screen countdown, offline, submitted, auto-submitted). Click any desk for a two-column monitoring panel with a live timeline and controls.

Also included: one-time student registration (one account per enrollment number, verified against the institution list or approved by staff), saved academic groups with automatic student mapping, a question bank (no MCQs) with per-student numbers, Regular Assessment and Main Examination modes, a personal diagonal watermark, the server-enforced 10-second full-screen rule, copy-paste blocking, an isolated coding sandbox, automatic evaluation, Top-3 leaderboards, academic and engagement grades (kept separate), admin recovery tools, and PDF / Excel / CSV reports.

## Repository layout

| Path | What it is |
|---|---|
| `apps/api` | **Main portal server** — Express + TypeScript, MongoDB (Mongoose), Socket.IO, Redis/BullMQ jobs, reports |
| `apps/web` | Next.js 15 + Tailwind frontend (all roles, exam screen, live command centre). Monaco and MediaPipe served locally |
| `apps/compiler` | **Code/compiler server** — runs student code in throw-away Docker sandboxes (or self-hosted Judge0) |
| `apps/media` | **Camera/video server** (Phase 2) — WebRTC signalling; video flows peer-to-peer |
| `e2e` | Playwright browser end-to-end tests + screenshots |
| `deploy` | Nginx config |
| `docs` | Deployment, security, SEB, Judge0, API, testing, feature status, proposal |
| `docker-compose.yml` | One-VPS deployment of all parts |

## Quick start (local development) — 2 commands

Only requirement: **Node.js 20 or newer**. MongoDB, Redis and Docker are optional.

```bash
npm install      # installs every part (api, web, compiler, media)
npm run dev      # sets up and starts everything
```

`npm run dev` does the rest by itself:
- creates the local `.env` files (development mode, demo accounts on);
- **database:** uses your MongoDB Atlas URI if you give one (see below); else your MongoDB on port 27017 if one is running; else it downloads and starts a local MongoDB (data kept in `.devdata/`);
- adds the demo data the first time: users, classes, tests and the **31-question bank** (coding questions with test cases and model answers). It never adds the same data twice;
- uses Redis if it is running, otherwise the built-in timers;
- runs student code in the Docker sandbox if available, otherwise directly on your computer (development only — build the safe sandbox with `npm run sandbox:build`).

**Use MongoDB Atlas:** copy `.env.example` (project root) to `.env` and paste your connection string:
```
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@cluster0.xxxxx.mongodb.net/aitr_portal?retryWrites=true&w=majority
```
If the URI has no database name, `aitr_portal` is used. In Atlas → Network Access, allow your IP. Then `npm run dev` puts the demo data and question bank into Atlas.
The root `.env` always wins over `apps/api/.env`, so you can switch to Atlas at any time.

**Start again from zero:** `npm run seed` — ⚠ this **empties the whole database** it points to and adds the demo data again. Do not run it on a database with real data.

<details><summary>Manual setup (servers / without the script)</summary>

```bash
mongod --replSet rs0 --dbpath ./data --bind_ip 127.0.0.1 --fork --logpath ./mongod.log
mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
redis-server --daemonize yes
docker build -t aitr-sandbox:latest apps/compiler/sandbox
for a in api web compiler media; do (cd apps/$a && npm install && cp .env.example .env); done
cp apps/web/.env.example apps/web/.env.local
(cd apps/api && npm run seed -- --reset)
(cd apps/api && npm run dev) & (cd apps/compiler && npm run dev) & (cd apps/media && npm run dev) & (cd apps/web && npm run dev)
```
</details>

Open http://localhost:3000. In development the login page has a **demo-user dropdown** (Head Admin, Admin/HOD, Teacher, Student — one click, password `Demo@1234`); it disappears automatically in production. Seeded tests: **AITR2026** (Python basics, mixed question types) and **AITR2027** (coding lab — sample and hidden test cases). The question bank has 31 demo questions, including 14 coding / debugging / code-completion problems, each with public + hidden test cases and a model answer verified in the sandbox.

Use the sun / moon button (top bar, login and landing pages) to switch **light / dark theme**; the choice is remembered in the browser and the first visit follows the device setting.

Phase 2 camera AI needs the model file once: `scripts/fetch-models.sh`.

## Tests
```bash
cd apps/api && npm test            # 69 API end-to-end tests (real MongoDB, Redis, Socket.IO, sandbox)
cd e2e && npx playwright test      # browser end-to-end tests incl. the 60-seat live hall
```
See `docs/TESTING.md` for what each covers and the last results.

## Documentation
- `docs/DEPLOYMENT.md` — Hostinger VPS / Oracle free tier, one server now, three servers later
- `docs/SECURITY.md` — security & student-privacy design
- `docs/SEB.md` — optional Safe Exam Browser setup
- `docs/JUDGE0.md` — optional self-hosted Judge0 backend
- `docs/API.md` — REST and Socket.IO reference
- `docs/DATABASE.md` — collections, indexes and data rules
- `docs/ARCHITECTURE.md` — system architecture diagram (three separable servers)
- `docs/FEATURE-STATUS.md` — done / Phase 2 / next release
- `docs/proposal/` — screenshots PDF (the proposal itself is a separate shared document)
- `e2e/screenshots/` — screenshots of the real application with clearly marked test data

No payment, pricing or subscription functionality is included.
