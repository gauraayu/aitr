import { CODE_TYPES } from '../models/question.js';
import { runBatch, runSql, normalizeOutput, CompilerUnavailable } from './compilerClient.js';

export interface EvalOutcome {
  marks: number;
  max: number;
  isCorrect: boolean | null;
  needsManual: boolean;
  autoEvaluated: boolean;
  detail?: any;
}

const norm = (s: unknown, caseSensitive?: boolean) => {
  let t = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!caseSensitive) t = t.toLowerCase();
  return t;
};

const roundTo = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/,/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function expectedNumbers(q: any, dynamicExpected?: number): number[] {
  if (dynamicExpected !== undefined && dynamicExpected !== null) return [Number(dynamicExpected)];
  return [q.answer?.value, ...(q.answer?.alternatives ?? [])].map(parseNumber).filter((n): n is number => n !== null);
}

/** Pure (non-code) evaluation. Returns null for types needing async execution. */
export function evaluateSimple(q: any, value: unknown, dynamicExpected?: number): EvalOutcome | null {
  const max = Number(q.marks ?? 0);
  const empty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.every((x) => !String(x ?? '').trim()));
  const zero = (detail?: any): EvalOutcome => ({ marks: 0, max, isCorrect: false, needsManual: false, autoEvaluated: true, detail });
  const full = (detail?: any): EvalOutcome => ({ marks: max, max, isCorrect: true, needsManual: false, autoEvaluated: true, detail });

  switch (q.type) {
    case 'SHORT_ANSWER':
      return empty ? zero({ reason: 'Not answered' }) : { marks: 0, max, isCorrect: null, needsManual: true, autoEvaluated: false };
    case 'INTEGER': {
      if (empty) return zero({ reason: 'Not answered' });
      const s = String(value).trim();
      if (!/^[-+]?\d+$/.test(s)) return zero({ reason: 'Not an integer' });
      const n = Number(s);
      const exp = expectedNumbers(q, dynamicExpected).map((x) => Math.round(x));
      return exp.includes(n) ? full() : zero();
    }
    case 'NUMERICAL':
    case 'FORMULA': {
      if (empty) return zero({ reason: 'Not answered' });
      const n = parseNumber(value);
      if (n === null) return zero({ reason: 'Not a number' });
      const tol = Math.abs(Number(q.answer?.tolerance ?? 0));
      const prec = q.answer?.precision;
      const exps = expectedNumbers(q, dynamicExpected);
      const hit = exps.some((e) => {
        if (tol > 0) return Math.abs(n - e) <= tol + 1e-12;
        if (prec !== undefined && prec !== null) return roundTo(n, prec) === roundTo(e, prec);
        return Math.abs(n - e) <= 1e-9 * Math.max(1, Math.abs(e));
      });
      return hit ? full() : zero();
    }
    case 'DECIMAL': {
      if (empty) return zero({ reason: 'Not answered' });
      const n = parseNumber(value);
      if (n === null) return zero({ reason: 'Not a number' });
      const prec = q.answer?.precision ?? 2;
      const tol = Math.abs(Number(q.answer?.tolerance ?? 0));
      const hit = expectedNumbers(q, dynamicExpected).some((e) => (tol > 0 ? Math.abs(n - e) <= tol + 1e-12 : roundTo(n, prec) === roundTo(e, prec)));
      return hit ? full() : zero();
    }
    case 'FILL_BLANK': {
      if (empty) return zero({ reason: 'Not answered' });
      const cs = !!q.answer?.caseSensitive;
      const acc = [q.answer?.value, ...(q.answer?.alternatives ?? [])].filter((x) => x !== undefined && x !== null && x !== '').map((x) => norm(x, cs));
      return acc.includes(norm(value, cs)) ? full() : zero();
    }
    case 'MULTI_BLANK': {
      const blanks: any[] = q.answer?.blanks ?? [];
      const vals: unknown[] = Array.isArray(value) ? value : [];
      if (!blanks.length) return zero({ reason: 'No blanks configured' });
      const per = blanks.map((b) => (typeof b.marks === 'number' ? b.marks : max / blanks.length));
      let got = 0;
      const results = blanks.map((b, i) => {
        const cs = b.caseSensitive ?? q.answer?.caseSensitive ?? false;
        const correct = (b.accepted ?? []).map((a: string) => norm(a, cs)).includes(norm(vals[i], cs));
        if (correct) got += per[i];
        return correct;
      });
      const allowPartial = q.answer?.partialMarks !== false;
      const allRight = results.every(Boolean);
      const marks = allowPartial ? Math.min(max, roundTo(got, 2)) : allRight ? max : 0;
      return { marks, max, isCorrect: allRight, needsManual: false, autoEvaluated: true, detail: { blanks: results } };
    }
    case 'OUTPUT_PREDICTION': {
      if (empty) return zero({ reason: 'Not answered' });
      const cs = q.answer?.caseSensitive ?? true;
      const n = (s: unknown) => {
        const t = normalizeOutput(String(s ?? '')).trim();
        return cs ? t : t.toLowerCase();
      };
      const acc = [q.answer?.value, ...(q.answer?.alternatives ?? [])].filter(Boolean).map(n);
      return acc.includes(n(value)) ? full() : zero();
    }
    default:
      return null;
  }
}

/** Code evaluation against all test cases (public + hidden) via the compiler service. */
export async function evaluateCode(q: any, value: any, allowedLanguages?: string[]): Promise<EvalOutcome & { run?: any }> {
  const max = Number(q.marks ?? 0);
  const source: string = value?.source ?? '';
  const language: string = value?.language ?? q.coding?.languages?.[0];
  if (!source.trim()) return { marks: 0, max, isCorrect: false, needsManual: false, autoEvaluated: true, detail: { reason: 'No code submitted' } };
  const langs = q.coding?.languages?.length ? q.coding.languages : allowedLanguages;
  if (langs?.length && !langs.includes(language)) return { marks: 0, max, isCorrect: false, needsManual: false, autoEvaluated: true, detail: { reason: `Language ${language} not allowed` } };
  const tcs: any[] = q.coding?.testCases ?? [];
  if (!tcs.length) return { marks: 0, max, isCorrect: null, needsManual: true, autoEvaluated: false, detail: { reason: 'No test cases configured' } };
  try {
    const out = await runBatch({ language, source, inputs: tcs.map((t) => t.input ?? ''), timeLimitMs: q.coding?.timeLimitMs, memoryMb: q.coding?.memoryMb });
    if (out.compile && out.compile.status === 'COMPILE_ERROR') {
      return { marks: 0, max, isCorrect: false, needsManual: false, autoEvaluated: true, detail: { status: 'COMPILE_ERROR', compileOutput: out.compile.compileOutput ?? out.compile.stderr, passed: 0, total: tcs.length } };
    }
    const anyMarks = tcs.some((t) => typeof t.marks === 'number' && t.marks > 0);
    let got = 0;
    const results = tcs.map((t, i) => {
      const r = out.results[i];
      const passed = r?.status === 'OK' && normalizeOutput(r.stdout) === normalizeOutput(t.expectedOutput ?? '');
      const w = anyMarks ? Number(t.marks ?? 0) : max / tcs.length;
      if (passed) got += w;
      return { hidden: !!t.hidden, status: passed ? 'PASSED' : r?.status === 'OK' ? 'WRONG_ANSWER' : r?.status, timeMs: r?.timeMs };
    });
    const passedCount = results.filter((r) => r.status === 'PASSED').length;
    const partial = q.answer?.partialMarks !== false;
    const marks = partial ? Math.min(max, roundTo(got, 2)) : passedCount === tcs.length ? max : 0;
    return { marks, max, isCorrect: passedCount === tcs.length, needsManual: false, autoEvaluated: true, detail: { passed: passedCount, total: tcs.length, results } };
  } catch (e: any) {
    if (e instanceof CompilerUnavailable) {
      // Never fake an evaluation result: leave it for teacher/manual re-evaluation.
      return { marks: 0, max, isCorrect: null, needsManual: true, autoEvaluated: false, detail: { reason: 'Compiler service unavailable — re-evaluate later', error: e.message } };
    }
    throw e;
  }
}

function canonicalRows(rows: any[][]) {
  return rows.map((r) => JSON.stringify(r.map((c) => (typeof c === 'number' ? Number(c.toFixed(6)) : c)))).sort();
}

export async function evaluateSql(q: any, value: unknown): Promise<EvalOutcome> {
  const max = Number(q.marks ?? 0);
  const query = String((value as any)?.source ?? value ?? '').trim();
  if (!query) return { marks: 0, max, isCorrect: false, needsManual: false, autoEvaluated: true, detail: { reason: 'Not answered' } };
  try {
    const [mine, ref] = await Promise.all([
      runSql({ setup: q.answer?.sqlSetup ?? '', query }),
      runSql({ setup: q.answer?.sqlSetup ?? '', query: q.answer?.referenceQuery ?? q.answer?.value ?? '' }),
    ]);
    if (ref.status !== 'OK') return { marks: 0, max, isCorrect: null, needsManual: true, autoEvaluated: false, detail: { reason: 'Reference query failed', error: ref.error } };
    if (mine.status !== 'OK') return { marks: 0, max, isCorrect: false, needsManual: false, autoEvaluated: true, detail: { status: 'SQL_ERROR', error: mine.error } };
    const same = JSON.stringify(canonicalRows(mine.rows ?? [])) === JSON.stringify(canonicalRows(ref.rows ?? []));
    return { marks: same ? max : 0, max, isCorrect: same, needsManual: false, autoEvaluated: true, detail: { rows: mine.rows?.length ?? 0 } };
  } catch (e: any) {
    if (e instanceof CompilerUnavailable) return { marks: 0, max, isCorrect: null, needsManual: true, autoEvaluated: false, detail: { reason: 'SQL sandbox unavailable — re-evaluate later' } };
    throw e;
  }
}

export async function evaluateAnswer(q: any, value: unknown, opts: { dynamicExpected?: number; allowedLanguages?: string[] } = {}): Promise<EvalOutcome> {
  if (CODE_TYPES.includes(q.type)) return evaluateCode(q, value, opts.allowedLanguages);
  if (q.type === 'SQL') return evaluateSql(q, value);
  const r = evaluateSimple(q, value, opts.dynamicExpected);
  if (!r) throw new Error(`Unsupported question type ${q.type}`);
  return r;
}
