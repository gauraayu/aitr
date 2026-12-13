import 'dotenv/config';
import dns from 'node:dns';

/* MongoDB Atlas "mongodb+srv://" addresses need a DNS SRV lookup. Many home / mobile networks
   (Jio, Airtel, some Wi-Fi routers) refuse it → "querySrv ECONNREFUSED _mongodb._tcp…".
   Use public DNS servers for these lookups. MONGODB_DNS_SERVERS=system turns this off. */
if ((process.env.MONGODB_URI ?? '').startsWith('mongodb+srv://')) {
  const custom = (process.env.MONGODB_DNS_SERVERS ?? '8.8.8.8,1.1.1.1').trim();
  if (custom && custom !== 'system') {
    try { dns.setServers([...custom.split(',').map((s) => s.trim()).filter(Boolean), ...dns.getServers()]); }
    catch (e) { console.warn('[db] could not set DNS servers:', (e as Error).message); }
  }
}

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing env ${name}`);
  return v;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 4000),
  mongoUri: req('MONGODB_URI', 'mongodb://127.0.0.1:27017/aitr_portal?replicaSet=rs0'),
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  sessionSecret: req('SESSION_SECRET', 'dev-only-session-secret-change-me'),
  webOrigin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(','),
  // Separate services (same VPS today, separate servers later — only these URLs change)
  compilerUrl: process.env.COMPILER_URL ?? 'http://127.0.0.1:4100',
  compilerApiKey: process.env.COMPILER_API_KEY ?? 'dev-compiler-key',
  mediaUrl: process.env.MEDIA_URL ?? 'http://127.0.0.1:4200',
  mediaSharedSecret: process.env.MEDIA_SHARED_SECRET ?? 'dev-media-secret',
  enableDemoAccounts: process.env.ENABLE_DEMO_ACCOUNTS === 'true' && process.env.NODE_ENV !== 'production',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  sebEnabled: process.env.SEB_ENABLED === 'true',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  // Background-job mode: 'bullmq' uses Redis; 'inline' uses in-process timers (dev without Redis)
  jobMode: (process.env.JOB_MODE ?? 'bullmq') as 'bullmq' | 'inline',
};
