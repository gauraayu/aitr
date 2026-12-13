# Deployment guide (simple)

The portal has **3 separate parts**. They only talk to each other through addresses in `.env` files, so you start on **one server** and later move any part to its own server by changing an address — no code change.

| Part | Folder | Port | Needed |
|---|---|---|---|
| 1. Main portal server (website + API + MongoDB + Redis) | `apps/api`, `apps/web` | 4000, 3000 | Always |
| 2. Code / compiler server | `apps/compiler` | 4100 | For coding / SQL questions |
| 3. Camera / video server | `apps/media` | 4200 | Phase 2 live camera / screen only |

## A. Pick a server
- **Oracle Cloud Always Free** — Arm VM (currently 2 OCPU / 12 GB RAM, 200 GB disk). ₹0, no end date, but free capacity can be hard to get in some regions and Oracle can change limits. Choose Ubuntu 24.04 (aarch64). Open ports 80/443 in the VCN security list **and** in the VM firewall.
- **Hostinger KVM 2** (2 vCPU, 8 GB RAM, 100 GB NVMe) — choose the Ubuntu 24.04 + Docker template. Start here if you prefer a paid, simple server. Move to KVM 4 for large exams.
- Point a domain/subdomain (e.g. `exam.aitr.example`) to the server IP (A record).

## B. One-server install (Docker)
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git certbot
git clone <your repo> aitr-portal && cd aitr-portal          # or unzip the delivered ZIP
docker build -t aitr-sandbox:latest apps/compiler/sandbox    # image student code runs in (works on x86 and Arm)
for a in api compiler media; do cp apps/$a/.env.example apps/$a/.env; done
```
Edit the three `.env` files:
- `SESSION_SECRET` — 64 random characters (`openssl rand -hex 32`)
- `COMPILER_API_KEY` — same value in `apps/api/.env` and `apps/compiler/.env`
- `MEDIA_SHARED_SECRET` — same value in `apps/api/.env` and `apps/media/.env`
- `WEB_ORIGIN=https://exam.aitr.example`, `MEDIA_URL=https://exam.aitr.example`
- To use **MongoDB Atlas** instead of the local database: set `MONGODB_URI=mongodb+srv://…/aitr_portal` (Atlas is already a replica set).

HTTPS certificate (free):
```bash
sudo certbot certonly --standalone -d exam.aitr.example
mkdir -p deploy/certs && sudo cp /etc/letsencrypt/live/exam.aitr.example/{fullchain,privkey}.pem deploy/certs/
sed -i 's/your-domain/exam.aitr.example/g' deploy/nginx.conf
```
Start:
```bash
docker compose up -d --build                         # Phase 1
docker compose --profile phase2 up -d --build        # + camera/video server
```
Create the first Head Admin (one time):
```bash
docker compose exec api node dist/createAdmin.js headadmin 'ChangeMe@2026' "Head Admin"
```
Sign in as `headadmin` / `ChangeMe@2026` → you are forced to set a new password → create departments, admins and teachers.

Phase 2 camera AI model (one time): `scripts/fetch-models.sh` then rebuild `web`.

## C. Without Docker (PM2)
Install Node 22, MongoDB 7 (run as replica set `rs0`), Redis, Docker (for the sandbox only), Nginx. In each app: `npm ci && npm run build`, then `pm2 start dist/server.js --name api` (and `compiler`, `media`); web: `npm run build && pm2 start "npx next start -p 3000" --name web`. Use `deploy/nginx.conf` with `api:4000` → `127.0.0.1:4000` etc.

## D. Moving a part to its own server later
1. **Compiler server** (first to move when coding exams grow): on the new VPS install Docker, copy `apps/compiler`, build `aitr-sandbox`, run it (`docker compose up compiler` or PM2). Allow port 4100 **only from the portal server's IP** (firewall). In `apps/api/.env` set `COMPILER_URL=http://<new-ip>:4100` and restart `api`. Increase `MAX_CONCURRENT` with CPU cores.
2. **Camera/video server**: copy `apps/media`, run behind HTTPS (its own subdomain, e.g. `media.exam.aitr.example`), set `MEDIA_URL=https://media.exam.aitr.example` in `apps/api/.env`. For students on strict networks add a TURN server (coturn) and list it in `ICE_SERVERS_JSON`. For very large live-video use, an SFU such as LiveKit can replace the peer-to-peer mode.
3. **Database**: move to MongoDB Atlas (or a dedicated VPS) by changing `MONGODB_URI`.
4. **Portal**: run 2+ `api` instances behind Nginx with sticky sessions and the Socket.IO Redis adapter (Redis is already present) when one server is not enough.

## E. Operations
- Backups: `mongodump --uri "$MONGODB_URI" --out /backup/$(date +%F)` daily (cron) + copy off-server; Atlas has its own backups.
- Health: Admin → System Health shows database, real-time, jobs, compiler and media status.
- Before a large exam, run a load test with a full class on the chosen server.
- Logs: `docker compose logs -f api compiler`.
