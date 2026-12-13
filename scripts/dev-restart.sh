#!/usr/bin/env bash
# Restarts all four services for local testing (API, compiler, media, web). Usage: scripts/dev-restart.sh [--reseed] [--build]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
pkill -f "apps/(api|compiler|media)/node_modules/.bin/tsx" || true
pkill -f "next-server" || true
sleep 1
redis-cli ping >/dev/null 2>&1 || redis-server --daemonize yes
[[ " $* " == *" --reseed "* ]] && (cd "$ROOT/apps/api" && npx tsx src/seed.ts --reset >/dev/null)
[[ " $* " == *" --build "* ]] && (cd "$ROOT/apps/web" && NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/web-build.log 2>&1 || { tail -30 /tmp/web-build.log; exit 1; })
(cd "$ROOT/apps/api" && nohup npx tsx src/server.ts > /tmp/api.log 2>&1 &)
(cd "$ROOT/apps/compiler" && SANDBOX_BACKEND=${SANDBOX_BACKEND:-docker} nohup npx tsx src/server.ts > /tmp/compiler.log 2>&1 &)
(cd "$ROOT/apps/media" && nohup npx tsx src/server.ts > /tmp/media.log 2>&1 &)
(cd "$ROOT/apps/web" && NEXT_TELEMETRY_DISABLED=1 nohup npx next start -p 3000 > /tmp/web.log 2>&1 &)
for i in $(seq 1 30); do curl -sf localhost:3000/api/health >/dev/null && curl -sf localhost:3000/ >/dev/null && break; sleep 1; done
echo "services up"
