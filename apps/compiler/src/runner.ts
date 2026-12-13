import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LANGS } from './languages.js';

export type Status = 'OK' | 'COMPILE_ERROR' | 'RUNTIME_ERROR' | 'TIME_LIMIT' | 'MEMORY_LIMIT' | 'INTERNAL_ERROR';
export interface RunResult { status: Status; stdout: string; stderr: string; compileOutput?: string; timeMs?: number; exitCode?: number | null }
export interface BatchResult { compile: RunResult | null; results: RunResult[] }

export const cfg = {
  backend: (process.env.SANDBOX_BACKEND ?? 'docker') as 'docker' | 'judge0' | 'local-unsafe',
  image: process.env.SANDBOX_IMAGE ?? 'aitr-sandbox:latest',
  dockerBin: process.env.DOCKER_BIN ?? 'docker',
  judge0Url: process.env.JUDGE0_URL ?? 'http://127.0.0.1:2358',
  judge0Token: process.env.JUDGE0_AUTH_TOKEN,
  maxOutputBytes: 64 * 1024,
};

const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

function exec(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number | null; stdout: string; stderr: string; killed: boolean }> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', killed = false;
    p.stdout.on('data', (d) => (out.length < 1e6 ? (out += d) : null));
    p.stderr.on('data', (d) => (err.length < 1e6 ? (err += d) : null));
    const t = setTimeout(() => { killed = true; p.kill('SIGKILL'); }, timeoutMs);
    p.on('close', (code) => { clearTimeout(t); resolve({ code, stdout: out, stderr: err, killed }); });
    p.on('error', (e) => { clearTimeout(t); resolve({ code: -1, stdout: '', stderr: String(e), killed }); });
  });
}

function classify(code: number, timeMs: number, limitMs: number, stderr: string): Status {
  if (code === 0) return 'OK';
  if (code === 124 || timeMs >= limitMs) return 'TIME_LIMIT';
  if (/MemoryError|OutOfMemoryError|std::bad_alloc|heap out of memory|Cannot allocate memory/i.test(stderr)) return 'MEMORY_LIMIT';
  if (code === 137) return 'MEMORY_LIMIT';
  return 'RUNTIME_ERROR';
}

/* ------------------------------------------------------------------ */
/* Docker sandbox: one throw-away container per batch                 */
/*   --network none, read-only rootfs, tmpfs /tmp, non-root user,      */
/*   all capabilities dropped, pids/cpu/memory limits.                 */
/* ------------------------------------------------------------------ */
async function dockerBatch(language: string, source: string, inputs: string[], timeLimitMs: number, memoryMb: number): Promise<BatchResult> {
  const L = LANGS[language];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aitr-run-'));
  const box = path.join(dir, 'box'), out = path.join(dir, 'out');
  await fs.mkdir(path.join(box, 'in'), { recursive: true });
  await fs.mkdir(out, { recursive: true });
  await fs.chmod(out, 0o777);
  await fs.chmod(dir, 0o755);
  await fs.chmod(box, 0o755);
  await fs.chmod(path.join(box, 'in'), 0o755);
  try {
    const file = L.file(source);
    await fs.writeFile(path.join(box, file), source);
    await Promise.all(inputs.map((inp, i) => fs.writeFile(path.join(box, 'in', `${i}`), inp.endsWith('\n') || inp === '' ? inp : inp + '\n')));
    const tSec = (timeLimitMs / 1000).toFixed(2);
    const vmem = L.limitVirtualMemory ? `ulimit -v ${memoryMb * 1024 + 65536};` : '';
    const script = [
      'set +e',
      'cd /tmp',
      `cp /box/${file} /tmp/${file}`,
      L.compile ? `${L.compile(file)} > /out/compile.out 2>&1; echo $? > /out/compile.code` : 'echo 0 > /out/compile.code',
      'if [ "$(cat /out/compile.code)" != "0" ]; then exit 0; fi',
      `i=0; while [ $i -lt ${inputs.length} ]; do`,
      `  s=$(date +%s%N); ( ${vmem} exec timeout -k 1 ${tSec} ${L.run(file, memoryMb)} ) < /box/in/$i > /tmp/o 2> /tmp/e; c=$?; e=$(date +%s%N)`,
      `  head -c ${cfg.maxOutputBytes} /tmp/o > /out/$i.out; head -c 16384 /tmp/e > /out/$i.err; echo "$c $(( (e - s) / 1000000 ))" > /out/$i.meta; rm -f /tmp/o /tmp/e`,
      '  i=$((i+1))',
      'done',
    ].join('\n');
    await fs.writeFile(path.join(box, 'run.sh'), script);
    const containerMb = memoryMb + L.extraContainerMb;
    const wall = 30000 + inputs.length * (timeLimitMs + 1500);
    const args = [
      'run', '--rm', '--network', 'none', '--read-only',
      '--tmpfs', '/tmp:rw,exec,nosuid,size=128m,mode=1777',
      '--memory', `${containerMb}m`, '--memory-swap', `${containerMb}m`,
      '--cpus', '1', '--pids-limit', '128', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
      '--user', '65534:65534', '--ulimit', 'fsize=67108864', '--ulimit', 'nofile=256:256',
      '-v', `${box}:/box:ro`, '-v', `${out}:/out:rw`,
      '-e', 'HOME=/tmp', '-e', 'JAVA_TOOL_OPTIONS=-Xshare:off',
      cfg.image, 'sh', '/box/run.sh',
    ];
    const r = await exec(cfg.dockerBin, args, wall);
    const cc = (await fs.readFile(path.join(out, 'compile.code'), 'utf8').catch(() => '')).trim();
    if (cc === '') return { compile: { status: 'INTERNAL_ERROR', stdout: '', stderr: (r.stderr || 'Sandbox failed to start').slice(0, 4000) }, results: inputs.map(() => ({ status: 'INTERNAL_ERROR', stdout: '', stderr: 'Sandbox error' })) };
    const compileOut = (await fs.readFile(path.join(out, 'compile.out'), 'utf8').catch(() => '')).replace(/\/tmp\//g, '').replace(/^Picked up JAVA_TOOL_OPTIONS.*\n/m, '');
    if (cc !== '0') {
      const res: RunResult = { status: 'COMPILE_ERROR', stdout: '', stderr: compileOut.slice(0, 8000), compileOutput: compileOut.slice(0, 8000) };
      return { compile: res, results: inputs.map(() => ({ ...res })) };
    }
    const results: RunResult[] = [];
    for (let i = 0; i < inputs.length; i++) {
      const meta = (await fs.readFile(path.join(out, `${i}.meta`), 'utf8').catch(() => '')).trim();
      if (!meta) {
        results.push({ status: r.killed ? 'TIME_LIMIT' : 'MEMORY_LIMIT', stdout: '', stderr: 'Execution stopped (resource limit)' });
        continue;
      }
      const [code, ms] = meta.split(' ').map(Number);
      const stdout = await fs.readFile(path.join(out, `${i}.out`), 'utf8').catch(() => '');
      const stderr = (await fs.readFile(path.join(out, `${i}.err`), 'utf8').catch(() => '')).replace(/\/tmp\//g, '').replace(/^Picked up JAVA_TOOL_OPTIONS.*\n/m, '');
      results.push({ status: classify(code, ms, timeLimitMs, stderr), stdout, stderr, timeMs: ms, exitCode: code });
    }
    return { compile: { status: 'OK', stdout: '', stderr: '', compileOutput: compileOut }, results };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ */
/* Judge0 (self-hosted) backend                                        */
/* ------------------------------------------------------------------ */
const J0: Record<number, Status> = { 3: 'OK', 5: 'TIME_LIMIT', 6: 'COMPILE_ERROR', 13: 'INTERNAL_ERROR', 14: 'INTERNAL_ERROR' };
async function judge0Batch(language: string, source: string, inputs: string[], timeLimitMs: number, memoryMb: number): Promise<BatchResult> {
  const L = LANGS[language];
  const results: RunResult[] = [];
  for (const stdin of inputs) {
    const r = await fetch(`${cfg.judge0Url}/submissions?base64_encoded=false&wait=true`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cfg.judge0Token ? { 'X-Auth-Token': cfg.judge0Token } : {}) },
      body: JSON.stringify({ source_code: source, language_id: L.judge0Id, stdin, cpu_time_limit: timeLimitMs / 1000, wall_time_limit: (timeLimitMs / 1000) * 3, memory_limit: memoryMb * 1024, enable_network: false }),
    });
    if (!r.ok) throw new Error(`Judge0 error ${r.status}`);
    const j: any = await r.json();
    const id = j.status?.id;
    let status: Status = J0[id] ?? 'RUNTIME_ERROR';
    if (id >= 7 && id <= 12 && /memory/i.test(j.status?.description ?? '')) status = 'MEMORY_LIMIT';
    if (status === 'COMPILE_ERROR') {
      const res: RunResult = { status, stdout: '', stderr: j.compile_output ?? '', compileOutput: j.compile_output ?? '' };
      return { compile: res, results: inputs.map(() => ({ ...res })) };
    }
    results.push({ status, stdout: j.stdout ?? '', stderr: j.stderr ?? '', timeMs: j.time ? Math.round(Number(j.time) * 1000) : undefined });
  }
  return { compile: { status: 'OK', stdout: '', stderr: '' }, results };
}

/* ------------------------------------------------------------------ */
/* local-unsafe: development only (no isolation!)                      */
/* ------------------------------------------------------------------ */
async function localBatch(language: string, source: string, inputs: string[], timeLimitMs: number, memoryMb: number): Promise<BatchResult> {
  if (process.env.NODE_ENV === 'production') throw new Error('local-unsafe backend is disabled in production');
  const L = LANGS[language];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aitr-unsafe-'));
  try {
    const file = L.file(source);
    await fs.writeFile(path.join(dir, file), source);
    if (L.compile) {
      const c = await exec('sh', ['-c', `cd ${shq(dir)} && ${L.compile(file)}`], 30000);
      if (c.code !== 0) {
        const res: RunResult = { status: 'COMPILE_ERROR', stdout: '', stderr: c.stderr + c.stdout, compileOutput: c.stderr + c.stdout };
        return { compile: res, results: inputs.map(() => ({ ...res })) };
      }
    }
    const results: RunResult[] = [];
    for (const [i, inp] of inputs.entries()) {
      await fs.writeFile(path.join(dir, `in${i}`), inp + '\n');
      const vmem = L.limitVirtualMemory ? `ulimit -v ${memoryMb * 1024 + 65536};` : '';
      const t0 = Date.now();
      const r = await exec('sh', ['-c', `cd ${shq(dir)} && ${vmem} timeout -k 1 ${(timeLimitMs / 1000).toFixed(2)} ${L.run(file, memoryMb)} < in${i}`], timeLimitMs + 5000);
      const ms = Date.now() - t0;
      results.push({ status: classify(r.code ?? 137, ms, timeLimitMs, r.stderr), stdout: r.stdout.slice(0, cfg.maxOutputBytes), stderr: r.stderr.slice(0, 16384), timeMs: ms, exitCode: r.code });
    }
    return { compile: { status: 'OK', stdout: '', stderr: '' }, results };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function runBatch(language: string, source: string, inputs: string[], timeLimitMs: number, memoryMb: number): Promise<BatchResult> {
  if (cfg.backend === 'judge0') return judge0Batch(language, source, inputs, timeLimitMs, memoryMb);
  if (cfg.backend === 'local-unsafe') return localBatch(language, source, inputs, timeLimitMs, memoryMb);
  return dockerBatch(language, source, inputs, timeLimitMs, memoryMb);
}

/* ------------------------------------------------------------------ */
/* SQL: in-memory SQLite inside the same sandbox                       */
/* ------------------------------------------------------------------ */
const SQL_RUNNER = `
import sqlite3, json, sys
setup = open('/box/setup.sql').read(); query = open('/box/query.sql').read().strip()
try:
    if not query: raise Exception('Empty query')
    low = query.lower()
    for bad in ('attach', 'load_extension', 'pragma'):
        if bad in low: raise Exception('Statement not allowed: ' + bad)
    con = sqlite3.connect(':memory:')
    con.executescript(setup)
    cur = con.execute(query.rstrip(';'))
    cols = [d[0] for d in cur.description] if cur.description else []
    rows = cur.fetchmany(1000)
    print(json.dumps({'status': 'OK', 'columns': cols, 'rows': rows}, default=str))
except Exception as e:
    print(json.dumps({'status': 'SQL_ERROR', 'error': str(e)[:2000]}))
`;

export async function runSql(setup: string, query: string, timeLimitMs = 3000): Promise<any> {
  const r = await runBatchRaw(SQL_RUNNER, { 'setup.sql': setup, 'query.sql': query }, timeLimitMs);
  try {
    return JSON.parse(r.trim().split('\n').pop() ?? '');
  } catch {
    return { status: 'SQL_ERROR', error: r.slice(0, 500) || 'Execution failed' };
  }
}

async function runBatchRaw(py: string, files: Record<string, string>, timeLimitMs: number): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aitr-sql-'));
  const box = path.join(dir, 'box');
  await fs.mkdir(box);
  await fs.chmod(dir, 0o755);
  await fs.chmod(box, 0o755);
  try {
    await fs.writeFile(path.join(box, 'runner.py'), py);
    for (const [k, v] of Object.entries(files)) await fs.writeFile(path.join(box, k), v);
    if (cfg.backend === 'local-unsafe') {
      if (process.env.NODE_ENV === 'production') throw new Error('local-unsafe disabled');
      const r = await exec('sh', ['-c', `cd ${shq(box)} && sed 's#/box/#./#g' runner.py > r2.py && timeout 5 python3 -I r2.py`], timeLimitMs + 5000);
      return r.stdout;
    }
    const r = await exec(cfg.dockerBin, ['run', '--rm', '--network', 'none', '--read-only', '--tmpfs', '/tmp:rw,size=32m,mode=1777', '--memory', '256m', '--cpus', '1', '--pids-limit', '32', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '65534:65534', '-v', `${box}:/box:ro`, cfg.image, 'timeout', String(Math.ceil(timeLimitMs / 1000)), 'python3', '-I', '/box/runner.py'], timeLimitMs + 20000);
    return r.stdout || r.stderr;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
