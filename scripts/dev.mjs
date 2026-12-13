// One-command local development:  npm run dev
// 1. creates the .env files for local use (only if they do not exist yet)
// 2. uses your MongoDB if one is running on port 27017 (or MONGODB_URI), otherwise downloads and starts a local one
//    (data is kept in .devdata/mongo, so it survives restarts)
// 3. uses Redis if it is running, otherwise the portal's built-in timers
// 4. adds demo data the first time (demo users, questions, demo tests)
// 5. starts api, compiler, media and web together — open http://localhost:3000
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SEED_ONLY = args.includes('--seed-only');
const RESET = args.includes('--reset');
const FAST = args.includes('--fast'); // npm start: build the website once, then every page opens instantly
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';
const C = { api: '\x1b[35m', compiler: '\x1b[33m', media: '\x1b[36m', web: '\x1b[32m', dev: '\x1b[34m', reset: '\x1b[0m' };
const log = (m) => console.log(`${C.dev}[setup]${C.reset} ${m}`);

if (!existsSync(path.join(root, 'apps/api/node_modules'))) {
  console.error('Packages are not installed yet. Run:  npm install   (then npm run dev)');
  process.exit(1);
}

/* ---------- helpers ---------- */
// npm is a .cmd file on Windows, which needs a shell; one command string avoids Node's DEP0190 warning
const run = (npmArgs, opts) => isWin ? spawn(`npm ${npmArgs.join(' ')}`, { ...opts, shell: true }) : spawn('npm', npmArgs, opts);
const portOpen = (port, host = '127.0.0.1') => new Promise((res) => {
  const s = net.connect({ port, host });
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
  s.setTimeout(800, () => { s.destroy(); res(false); });
});
const readEnv = (file) => {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
};
const writeEnvIfMissing = (file, lines) => {
  if (existsSync(file)) return false;
  writeFileSync(file, lines.join('\n') + '\n');
  return true;
};

/* ---------- 0. optional MongoDB Atlas URI: put MONGODB_URI=... in the root .env file ---------- */
const withDbName = (uri) => {
  if (!uri) return uri;
  // mongodb+srv://user:pass@cluster.x.mongodb.net/?retryWrites=true  →  …mongodb.net/aitr_portal?retryWrites=true
  const m = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/]+)(\/([^?]*))?(\?.*)?$/);
  if (!m) return uri;
  return m[3] ? uri : `${m[1]}/aitr_portal${m[4] ?? ''}`;
};
const rootEnv = readEnv(path.join(root, '.env'));
const atlasUri = withDbName(process.env.MONGODB_URI || rootEnv.MONGODB_URI || '');

// Atlas SRV lookups fail on many Indian ISPs / routers (querySrv ECONNREFUSED) → use public DNS for them
if (atlasUri.startsWith('mongodb+srv://')) {
  const dnsList = (process.env.MONGODB_DNS_SERVERS || rootEnv.MONGODB_DNS_SERVERS || '8.8.8.8,1.1.1.1').trim();
  if (dnsList !== 'system') {
    const dns = await import('node:dns');
    dns.setServers([...dnsList.split(',').map((x) => x.trim()).filter(Boolean), ...dns.getServers()]);
    process.env.MONGODB_DNS_SERVERS = dnsList;
  }
}

/* ---------- 1. local .env files ---------- */
const secret = () => crypto.randomBytes(24).toString('hex');
const apiEnvFile = path.join(root, 'apps/api/.env');
const existingApi = readEnv(apiEnvFile);
const compilerKey = existingApi.COMPILER_API_KEY && !existingApi.COMPILER_API_KEY.startsWith('change-me') ? existingApi.COMPILER_API_KEY : secret();
const mediaSecret = existingApi.MEDIA_SHARED_SECRET && !existingApi.MEDIA_SHARED_SECRET.startsWith('change-me') ? existingApi.MEDIA_SHARED_SECRET : secret();
if (writeEnvIfMissing(apiEnvFile, [
  '# Local development settings (created by npm run dev). Never use these values on a server.',
  'NODE_ENV=development', 'PORT=4000',
  `MONGODB_URI=${atlasUri || 'mongodb://127.0.0.1:27017/aitr_portal?replicaSet=rs0'}`,
  'REDIS_URL=redis://127.0.0.1:6379',
  `SESSION_SECRET=${secret()}`, 'WEB_ORIGIN=http://localhost:3000', 'COOKIE_SECURE=false',
  'COMPILER_URL=http://127.0.0.1:4100', `COMPILER_API_KEY=${compilerKey}`,
  'MEDIA_URL=http://localhost:4200', `MEDIA_SHARED_SECRET=${mediaSecret}`,
  'UPLOAD_DIR=uploads', 'ENABLE_DEMO_ACCOUNTS=true',
])) log('created apps/api/.env (development, demo accounts on)');
const apiEnv = readEnv(apiEnvFile);
writeEnvIfMissing(path.join(root, 'apps/compiler/.env'), ['PORT=4100', `COMPILER_API_KEY=${apiEnv.COMPILER_API_KEY}`, 'SANDBOX_BACKEND=docker', 'SANDBOX_IMAGE=aitr-sandbox:latest', 'MAX_CONCURRENT=4', 'MAX_QUEUE=200']);
writeEnvIfMissing(path.join(root, 'apps/media/.env'), ['PORT=4200', `MEDIA_SHARED_SECRET=${apiEnv.MEDIA_SHARED_SECRET}`, 'WEB_ORIGIN=http://localhost:3000', 'ICE_SERVERS_JSON=[{"urls":"stun:stun.l.google.com:19302"}]']);
writeEnvIfMissing(path.join(root, 'apps/web/.env.local'), ['API_INTERNAL_URL=http://127.0.0.1:4000', 'NEXT_PUBLIC_SOCKET_URL=http://localhost:4000']);

/* ---------- 2. MongoDB (replica set, needed for safe exam submission) ---------- */
let mongoUri = atlasUri || withDbName(apiEnv.MONGODB_URI) || 'mongodb://127.0.0.1:27017/aitr_portal?replicaSet=rs0';
let memServer = null;
const isLocal27017 = /127\.0\.0\.1:27017|localhost:27017/.test(mongoUri);
if (isLocal27017 && !(await portOpen(27017))) {
  log('No MongoDB found on port 27017 — starting a local one (first time: downloads MongoDB, ~100 MB) …');
  const { MongoMemoryReplSet } = await import('mongodb-memory-server-core');
  const dbPath = path.join(root, '.devdata', 'mongo');
  mkdirSync(dbPath, { recursive: true });
  memServer = await MongoMemoryReplSet.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.14' },
    replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: 27017, dbPath, storageEngine: 'wiredTiger' }],
  });
  await memServer.waitUntilRunning();
  log(`MongoDB running (data kept in .devdata/mongo)`);
} else if (isLocal27017) {
  // your own mongod: make sure it is a replica set
  const { MongoClient } = await import('mongodb');
  const c = new MongoClient('mongodb://127.0.0.1:27017/?directConnection=true', { serverSelectionTimeoutMS: 4000 });
  try {
    await c.connect();
    try { await c.db('admin').command({ replSetGetStatus: 1 }); }
    catch (e) {
      if (/no replset config|NotYetInitialized/i.test(String(e.message ?? e.codeName))) {
        await c.db('admin').command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27017' }] } });
        log('initialised your MongoDB as replica set rs0');
        await new Promise((r) => setTimeout(r, 3000));
      } else if (/not running with --replSet/i.test(String(e.message))) {
        console.error('\nYour MongoDB on port 27017 is not started as a replica set. Stop it and run `npm run dev` again (a local one starts automatically),\nor start it with:  mongod --replSet rs0 --dbpath <folder>\n');
        process.exit(1);
      }
    }
  } finally { await c.close(); }
  log('using your MongoDB on port 27017');
} else log(`using MongoDB at ${mongoUri.replace(/\/\/([^:@/]+):([^@]+)@/, '//$1:****@').split('?')[0]}`);

// wait until the database accepts writes (a fresh replica set needs a few seconds to elect a primary)
{
  const { MongoClient } = await import('mongodb');
  let ready = false;
  let lastDbError = null;
  for (let i = 0; i < 30 && !ready; i++) {
    const c = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5000 });
    try { await c.connect(); const h = await c.db('admin').command({ hello: 1 }); ready = !!h.isWritablePrimary || !!h.msg; }
    catch (e) { lastDbError = e; } finally { await c.close().catch(() => {}); }
    if (!ready) await new Promise((r) => setTimeout(r, 2000));
  }
  if (!ready) {
    const m = String(lastDbError?.message ?? '');
    if (/querySrv|ENOTFOUND|ECONNREFUSED _mongodb|ETIMEOUT/i.test(m)) console.error('\nDNS problem while finding your Atlas cluster: ' + m + '\nFix: in .env set MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1 (default), or change your computer/router DNS to 8.8.8.8,\nor use Atlas → Connect → Drivers → the older "mongodb://" (non-srv) connection string.\n');
    else if (/auth|bad auth/i.test(m)) console.error('\nAtlas rejected the username or password in MONGODB_URI (special characters like @ # % in the password must be URL-encoded).\n');
    else if (m) console.error('\nDatabase error: ' + m);
  }
  if (!ready) { console.error('\nCould not connect to MongoDB at the configured address. If you use Atlas, check the URI, the password and Network Access (add your IP).\n'); process.exit(1); }
}

/* ---------- 3. Redis is optional ---------- */
const redisUp = await portOpen(6379);
const jobEnv = redisUp ? {} : { JOB_MODE: 'inline' };
log(redisUp ? 'Redis found — using it for exam timers' : 'Redis not running — using built-in timers (fine for local use)');

/* ---------- 4. demo data ---------- */
// async on purpose: a blocking spawn would freeze this process, and with it the local MongoDB it hosts
const runSeed = (reset) => new Promise((resolve) => {
  const p = run(['run', 'seed', '--', ...(reset ? ['--reset'] : [])], { cwd: path.join(root, 'apps/api'), stdio: 'inherit', env: { ...process.env, MONGODB_URI: mongoUri } });
  p.on('exit', (status) => resolve({ status }));
});
if (apiEnv.ENABLE_DEMO_ACCOUNTS === 'true' || SEED_ONLY) {
  log(RESET ? 'resetting demo data …' : 'adding demo data if missing …');
  let r = await runSeed(RESET);
  if (r.status !== 0) { log('retrying demo data once …'); await new Promise((x) => setTimeout(x, 3000)); r = await runSeed(RESET); }
  if (r.status !== 0) log('demo data step reported a problem (see above) — continuing');
}
if (SEED_ONLY) { await memServer?.stop({ doCleanup: false }); process.exit(0); }

/* ---------- 5. code runner backend ---------- */
let sandbox = readEnv(path.join(root, 'apps/compiler/.env')).SANDBOX_BACKEND || 'docker';
if (sandbox === 'docker') {
  const img = isWin ? spawnSync('docker image inspect aitr-sandbox:latest', { stdio: 'ignore', shell: true }) : spawnSync('docker', ['image', 'inspect', 'aitr-sandbox:latest'], { stdio: 'ignore' });
  if (img.status !== 0) {
    sandbox = 'local-unsafe';
    log('Docker sandbox image not found → running student code directly on this computer (development only).');
    log('  For the safe sandbox later: install Docker, then run  npm run sandbox:build');
  }
}

/* ---------- 6. start everything ---------- */
const busy = [];
for (const [port, what] of [[3000, 'website'], [4000, 'api'], [4100, 'compiler'], [4200, 'media']]) if (await portOpen(port)) busy.push([port, what]);
if (busy.length) {
  console.error(`\n✖ Port ${busy.map(([p, w]) => `${p} (${w})`).join(', ')} is already used by another program — probably an earlier "npm run dev" or another project.`);
  console.error(isWin
    ? `  Close the other terminal, or find and stop it:\n    netstat -ano | findstr :${busy[0][0]}\n    taskkill /PID <number at the end of the line> /F\n  Then run  npm run dev  again.\n`
    : `  Close the other terminal, or stop it with:  npx kill-port ${busy.map(([p]) => p).join(' ')}\n  Then run  npm run dev  again.\n`);
  process.exit(1);
}

const procs = [];
const start = (name, cwd, env = {}) => {
  const p = run(['run', 'dev'], { cwd: path.join(root, cwd), env: { ...process.env, ...env } });
  const pipe = (stream) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d.toString();
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const l of lines) if (l.trim()) console.log(`${C[name]}[${name.padEnd(8)}]${C.reset} ${l}`);
    });
  };
  pipe(p.stdout); pipe(p.stderr);
  p.on('exit', (code) => console.log(`${C[name]}[${name}]${C.reset} stopped (${code})`));
  procs.push(p);
};
start('api', 'apps/api', { MONGODB_URI: mongoUri, ...jobEnv });
start('compiler', 'apps/compiler', { SANDBOX_BACKEND: sandbox, NODE_ENV: 'development' });
start('media', 'apps/media');
if (FAST) {
  // rebuild only when a website file changed since the last build
  const web = path.join(root, 'apps/web');
  const { statSync, readdirSync } = await import('node:fs');
  const newest = (dir) => { let m = 0; for (const e of readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); m = Math.max(m, e.isDirectory() ? newest(f) : statSync(f).mtimeMs); } return m; };
  const built = existsSync(path.join(web, '.next/BUILD_ID')) ? statSync(path.join(web, '.next/BUILD_ID')).mtimeMs : 0;
  const changed = !built || Math.max(newest(path.join(web, 'src')), newest(path.join(web, 'public', 'brand')), statSync(path.join(web, 'package.json')).mtimeMs, statSync(path.join(web, 'next.config.mjs')).mtimeMs) > built;
  let b = 0;
  if (changed) {
    log('building the website for fast mode (1–3 minutes; only when website files have changed) …');
    b = await new Promise((resolve) => { const p = run(['run', 'build'], { cwd: web, stdio: 'inherit' }); p.on('exit', (status) => resolve(status)); });
  } else log('website unchanged since the last build — starting straight away');
  if (b !== 0) { console.error('Website build failed — see the messages above. You can still use  npm run dev'); await stop(); }
  const p = run(['run', 'start'], { cwd: path.join(root, 'apps/web'), env: { ...process.env } });
  const pipe = (stream) => stream.on('data', (d) => String(d).split('\n').filter((l) => l.trim()).forEach((l) => console.log(`${C.web}[web     ]${C.reset} ${l}`)));
  pipe(p.stdout); pipe(p.stderr); procs.push(p);
} else start('web', 'apps/web');

(async () => {
  for (let i = 0; i < 120; i++) {
    if ((await portOpen(3000)) && (await portOpen(4000))) {
      console.log(`\n${C.web}✔ Portal is running →  http://localhost:3000${C.reset}`);
      console.log('  Login page → "Demo account" dropdown → choose a user → Sign in   (password for all: Demo@1234)');
      console.log('  Demo test codes: AITR2026 (Python basics), AITR2027 (coding lab).   Stop with Ctrl + C\n');
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
})();

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  log('stopping …');
  for (const p of procs) { try { isWin ? spawnSync('taskkill', ['/pid', String(p.pid), '/t', '/f']) : p.kill('SIGINT'); } catch { /* already stopped */ } }
  await memServer?.stop({ doCleanup: false });
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);