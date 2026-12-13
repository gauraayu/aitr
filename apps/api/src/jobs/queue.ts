import { Queue, Worker, type Job } from 'bullmq';
import { Redis as IORedis } from 'ioredis';
import { config } from '../config.js';

type Handler = (data: any) => Promise<void>;
const handlers: Record<string, Handler> = {};
export function registerJobHandler(name: string, h: Handler) {
  handlers[name] = h;
}

let queue: Queue | null = null;
let worker: Worker | null = null;
let connection: IORedis | null = null;
const inlineTimers = new Map<string, NodeJS.Timeout>();
let redisOk = false;

function dbName() {
  const m = config.mongoUri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
  return m?.[1] || 'aitr';
}

export async function startJobs() {
  if (config.jobMode === 'inline') return;
  try {
    connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null, lazyConnect: true, retryStrategy: (n) => Math.min(n * 500, 5000) });
    let warned = false;
    connection.on('error', (e) => {
      if (!warned) console.warn(`[jobs] Redis error: ${e.message} (DB sweeper keeps deadlines enforced)`);
      warned = true;
    });
    connection.on('ready', () => (warned = false));
    await connection.connect();
    redisOk = true;
    // Prefix by database so two deployments (or tests) sharing one Redis never steal each other's jobs.
    const prefix = `bull:${process.env.JOB_PREFIX ?? dbName()}`;
    queue = new Queue('exam-deadlines', { connection, prefix });
    worker = new Worker(
      'exam-deadlines',
      async (job: Job) => {
        const h = handlers[job.name];
        if (h) await h(job.data);
      },
      { connection: new IORedis(config.redisUrl, { maxRetriesPerRequest: null }), concurrency: 10, prefix },
    );
    worker.on('failed', (job, err) => console.error(`[jobs] ${job?.name} failed`, err.message));
  } catch (e: any) {
    console.warn(`[jobs] Redis unavailable (${e.message}); falling back to in-process timers + DB sweeper`);
    redisOk = false;
  }
}

/** Schedule a job at an absolute time. Idempotent per jobId. The DB sweeper is a second safety net. */
export async function scheduleAt(name: string, jobId: string, at: Date, data: unknown) {
  const delay = Math.max(0, at.getTime() - Date.now());
  if (queue && redisOk) {
    await queue.add(name, data, { jobId: jobId.replace(/:/g, '_'), delay, removeOnComplete: 1000, removeOnFail: 1000, attempts: 3, backoff: { type: 'fixed', delay: 1000 } });
    return;
  }
  clearTimeout(inlineTimers.get(jobId));
  inlineTimers.set(
    jobId,
    setTimeout(() => {
      inlineTimers.delete(jobId);
      handlers[name]?.(data).catch((e) => console.error(`[jobs] ${name}`, e));
    }, delay),
  );
}

export function jobsHealth() {
  return { mode: queue && redisOk ? 'bullmq' : 'inline', redis: redisOk };
}

export async function stopJobs() {
  await worker?.close();
  await queue?.close();
  connection?.disconnect();
  inlineTimers.forEach((t) => clearTimeout(t));
}
