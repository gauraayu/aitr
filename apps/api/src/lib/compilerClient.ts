import { config } from '../config.js';

export interface RunRequest {
  language: string;
  source: string;
  stdin?: string;
  timeLimitMs?: number;
  memoryMb?: number;
}
export interface RunResult {
  status: 'OK' | 'COMPILE_ERROR' | 'RUNTIME_ERROR' | 'TIME_LIMIT' | 'MEMORY_LIMIT' | 'INTERNAL_ERROR';
  stdout: string;
  stderr: string;
  compileOutput?: string;
  timeMs?: number;
  exitCode?: number | null;
}

export class CompilerUnavailable extends Error {}

async function call(path: string, body: unknown, timeoutMs = 60000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${config.compilerUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': config.compilerApiKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new CompilerUnavailable(j?.error ?? `Compiler service error ${r.status}`);
    return j;
  } catch (e: any) {
    if (e instanceof CompilerUnavailable) throw e;
    throw new CompilerUnavailable(`Compiler service unreachable (${config.compilerUrl}): ${e.message}`);
  } finally {
    clearTimeout(t);
  }
}

/** Runs source against many inputs in one compile. */
export async function runBatch(req: Omit<RunRequest, 'stdin'> & { inputs: string[] }): Promise<{ compile: RunResult | null; results: RunResult[] }> {
  return call('/v1/batch', req, 120000);
}

export async function runSql(req: { setup: string; query: string; timeLimitMs?: number }): Promise<{ status: string; columns?: string[]; rows?: any[][]; error?: string }> {
  return call('/v1/sql', req, 30000);
}

export async function compilerHealth() {
  try {
    const r = await fetch(`${config.compilerUrl}/health`, { signal: AbortSignal.timeout(3000) });
    return r.ok ? await r.json() : { ok: false };
  } catch {
    return { ok: false };
  }
}

export const normalizeOutput = (s: string) =>
  (s ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
