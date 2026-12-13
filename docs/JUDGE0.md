# Optional: self-hosted Judge0 backend

The compiler server's default backend (`SANDBOX_BACKEND=docker`) is a built-in, tested Docker sandbox — Judge0 is **not required**. Use Judge0 only if you already run it or need its extra languages.

1. On the compiler VPS (Ubuntu, x86-64; Judge0 needs cgroup v1 — on Ubuntu 22.04+ add `systemd.unified_cgroup_hierarchy=0` to the kernel command line and reboot):
   ```bash
   # download the latest release ZIP from https://github.com/judge0/judge0/releases and follow its deployment notes, then:
   # set REDIS_PASSWORD, POSTGRES_PASSWORD and AUTHN_TOKEN in judge0.conf; set ENABLE_NETWORK=false
   docker compose up -d db redis && sleep 10 && docker compose up -d
   ```
2. In `apps/compiler/.env`:
   ```
   SANDBOX_BACKEND=judge0
   JUDGE0_URL=http://127.0.0.1:2358
   JUDGE0_AUTH_TOKEN=<AUTHN_TOKEN>
   ```
3. Restart the compiler server. Language IDs used: Python 71, C 50, C++ 54, Java 62, JavaScript 63. SQL questions keep using the built-in SQLite sandbox.

Keep Judge0 reachable only from the compiler server (bind to 127.0.0.1 or firewall it). Status: client implemented; not run in this build environment.
