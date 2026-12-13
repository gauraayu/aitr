import crypto from 'node:crypto';
import { create, all } from 'mathjs';

const math = create(all, {});
// Lock down the expression parser: formulas are plain arithmetic over the declared variables.
const limitedEvaluate = math.evaluate;
math.import(
  {
    import: () => { throw new Error('disabled'); },
    createUnit: () => { throw new Error('disabled'); },
    evaluate: () => { throw new Error('disabled'); },
    parse: () => { throw new Error('disabled'); },
    simplify: () => { throw new Error('disabled'); },
    derivative: () => { throw new Error('disabled'); },
  },
  { override: true },
);

export interface VariableDef {
  name: string;
  mode: 'fixed' | 'list' | 'range';
  value?: number;
  values?: number[];
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
}

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,19}$/;

/** Deterministic PRNG from a string seed (so a student's values never change on reload). */
function rng(seed: string) {
  let h = crypto.createHash('sha256').update(seed).digest();
  let i = 0;
  return () => {
    if (i + 4 > h.length) {
      h = crypto.createHash('sha256').update(h).digest();
      i = 0;
    }
    const n = h.readUInt32BE(i);
    i += 4;
    return n / 0x100000000;
  };
}

const round = (x: number, d: number) => {
  const f = 10 ** d;
  return Math.round(x * f) / f;
};

export function validateDynamic(vars: VariableDef[], formula: string) {
  const errors: string[] = [];
  if (!vars?.length) errors.push('At least one variable is required');
  if (!formula?.trim()) errors.push('Answer formula is required');
  const names = new Set<string>();
  for (const v of vars ?? []) {
    if (!NAME_RE.test(v.name)) errors.push(`Invalid variable name "${v.name}"`);
    if (names.has(v.name)) errors.push(`Duplicate variable "${v.name}"`);
    names.add(v.name);
    if (v.mode === 'fixed' && typeof v.value !== 'number') errors.push(`Variable ${v.name}: value required`);
    if (v.mode === 'list' && !(v.values?.length)) errors.push(`Variable ${v.name}: list of values required`);
    if (v.mode === 'range') {
      if (typeof v.min !== 'number' || typeof v.max !== 'number') errors.push(`Variable ${v.name}: min and max required`);
      else if (v.min > v.max) errors.push(`Variable ${v.name}: min must be ≤ max`);
      if (v.step !== undefined && v.step <= 0) errors.push(`Variable ${v.name}: step must be > 0`);
    }
  }
  if (!errors.length) {
    // Try the formula with every variable at its first value
    try {
      const scope = Object.fromEntries(vars.map((v) => [v.name, v.mode === 'fixed' ? v.value : v.mode === 'list' ? v.values![0] : v.min]));
      const r = limitedEvaluate(formula, scope);
      if (typeof r !== 'number' || !Number.isFinite(r)) errors.push('Formula must produce a finite number');
    } catch (e: any) {
      errors.push(`Formula error: ${e.message}`);
    }
  }
  return errors;
}

export function generateValues(vars: VariableDef[], seed: string): Record<string, number> {
  const r = rng(seed);
  const out: Record<string, number> = {};
  for (const v of vars) {
    if (v.mode === 'fixed') out[v.name] = Number(v.value);
    else if (v.mode === 'list') out[v.name] = v.values![Math.floor(r() * v.values!.length)];
    else {
      const step = v.step && v.step > 0 ? v.step : 1;
      const count = Math.floor((v.max! - v.min!) / step + 1e-9) + 1;
      out[v.name] = round(v.min! + step * Math.floor(r() * count), v.decimals ?? 0);
    }
  }
  return out;
}

export function computeAnswer(formula: string, values: Record<string, number>, precision?: number) {
  const r = limitedEvaluate(formula, { ...values });
  if (typeof r !== 'number' || !Number.isFinite(r)) throw new Error('Formula did not evaluate to a finite number (check for division by zero)');
  return precision !== undefined && precision !== null ? round(r, precision) : r;
}

export function renderTemplate(text: string, values: Record<string, number>) {
  return (text ?? '').replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, n) => (n in values ? String(values[n]) : m));
}

/** Build the variant for one question of one attempt, retrying if a value combination makes the formula invalid. */
export function buildVariant(q: any, seed: string) {
  const vars: VariableDef[] = q.dynamic.variables;
  for (let i = 0; i < 25; i++) {
    const values = generateValues(vars, `${seed}:${i}`);
    try {
      const expected = computeAnswer(q.dynamic.formula, values, q.answer?.precision ?? undefined);
      return { values, expected };
    } catch {
      /* try another combination */
    }
  }
  throw new Error(`Could not generate valid values for question "${q.title}"`);
}
