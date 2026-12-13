import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import { runBatch, runSql, cfg } from './runner.js';
import { LANGS } from './languages.js';

/**
 * AITR Code Execution Service — runs untrusted student code away from the main portal.
 * Same VPS today; move to its own server later by changing COMPILER_URL in the portal.
 */
const PORT = Number(process.env.PORT ?? 4100);
const API_KEY = process.env.COMPILER_API_KEY ?? 'dev-compiler-key';
const MAX_CONCURRENT = Number(process.env.MAX_CONCURRENT ?? 4);
const MAX_QUEUE = Number(process.env.MAX_QUEUE ?? 200);

let running = 0;
let failed = 0;
let executed = 0;
const queue: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) {
    if (queue.length >= MAX_QUEUE) throw Object.assign(new Error('Execution queue is full, retry shortly'), { status: 429 });
    await new Promise<void>((r) => queue.push(r));
  }
  running++;
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => res.json({ ok: true, backend: cfg.backend, running, queued: queue.length, executed, failed, maxConcurrent: MAX_CONCURRENT, languages: Object.keys(LANGS) }));

app.use((req, res, next) => {
  const k = req.get('x-api-key') ?? '';
  const a = Buffer.from(k), b = Buffer.from(API_KEY);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Unauthorized' });
  next();
});

app.post('/v1/batch', async (req, res) => {
  const { language, source, inputs } = req.body ?? {};
  const timeLimitMs = Math.min(10000, Math.max(100, Number(req.body?.timeLimitMs ?? 2000)));
  const memoryMb = Math.min(512, Math.max(32, Number(req.body?.memoryMb ?? 128)));
  if (!LANGS[language]) return res.status(400).json({ error: `Unsupported language: ${language}` });
  if (typeof source !== 'string' || !source.length || source.length > 100000) return res.status(400).json({ error: 'Invalid source' });
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 50 || inputs.some((x) => typeof x !== 'string' || x.length > 1_000_000)) return res.status(400).json({ error: 'Invalid inputs' });
  try {
    const r = await withSlot(() => runBatch(language, source, inputs, timeLimitMs, memoryMb));
    executed++;
    res.json(r);
  } catch (e: any) {
    failed++;
    res.status(e.status ?? 500).json({ error: e.message });
  }
});

app.post('/v1/sql', async (req, res) => {
  const { setup, query } = req.body ?? {};
  if (typeof query !== 'string' || query.length > 10000 || (setup && typeof setup !== 'string') || (setup ?? '').length > 200000) return res.status(400).json({ error: 'Invalid SQL request' });
  try {
    const r = await withSlot(() => runSql(setup ?? '', query, Number(req.body?.timeLimitMs ?? 3000)));
    executed++;
    res.json(r);
  } catch (e: any) {
    failed++;
    res.status(e.status ?? 500).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`[compiler] listening on :${PORT} backend=${cfg.backend}`));
