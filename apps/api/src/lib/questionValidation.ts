import { z } from 'zod';
import { QUESTION_TYPES, CODE_TYPES, LANGUAGES } from '../models/question.js';
import { validateDynamic, type VariableDef } from './variables.js';

const variable = z.object({
  name: z.string().trim().min(1).max(20),
  mode: z.enum(['fixed', 'list', 'range']),
  value: z.coerce.number().optional(),
  values: z.array(z.coerce.number()).optional(),
  min: z.coerce.number().optional(),
  max: z.coerce.number().optional(),
  step: z.coerce.number().optional(),
  decimals: z.coerce.number().int().min(0).max(6).optional(),
});

export const questionInput = z.object({
  type: z.enum(QUESTION_TYPES),
  title: z.string().trim().min(1).max(500),
  body: z.string().max(20000).optional().default(''),
  imageUrl: z.string().max(500).optional().or(z.literal('')),
  subject: z.string().max(120).optional(),
  unit: z.string().max(120).optional(),
  topic: z.string().max(120).optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  marks: z.coerce.number().min(0).max(1000),
  estimatedSeconds: z.coerce.number().int().min(0).max(36000).optional(),
  bank: z.string().max(120).optional(),
  answer: z
    .object({
      value: z.string().max(5000).optional(),
      alternatives: z.array(z.string().max(1000)).max(50).optional(),
      caseSensitive: z.boolean().optional(),
      tolerance: z.coerce.number().min(0).optional(),
      precision: z.coerce.number().int().min(0).max(10).optional().nullable(),
      blanks: z.array(z.object({ accepted: z.array(z.string().max(500)).min(1), caseSensitive: z.boolean().optional(), marks: z.coerce.number().min(0).optional() })).max(30).optional(),
      modelAnswer: z.string().max(10000).optional(),
      rubric: z.string().max(5000).optional(),
      explanation: z.string().max(10000).optional(),
      partialMarks: z.boolean().optional(),
      sqlSetup: z.string().max(20000).optional(),
      referenceQuery: z.string().max(5000).optional(),
    })
    .default({}),
  dynamic: z.object({ enabled: z.boolean(), variables: z.array(variable).max(10).default([]), formula: z.string().max(500).optional(), sameForAll: z.boolean().optional() }).optional(),
  coding: z
    .object({
      languages: z.array(z.enum(LANGUAGES)).optional(),
      starterCode: z.record(z.string(), z.string().max(20000)).optional(),
      inputFormat: z.string().max(3000).optional(),
      outputFormat: z.string().max(3000).optional(),
      constraints: z.string().max(3000).optional(),
      timeLimitMs: z.coerce.number().int().min(100).max(10000).optional(),
      memoryMb: z.coerce.number().int().min(16).max(512).optional(),
      testCases: z.array(z.object({ input: z.string().max(100000).default(''), expectedOutput: z.string().max(100000).default(''), hidden: z.boolean().default(false), marks: z.coerce.number().min(0).optional() })).max(50).optional(),
      referenceSolution: z.object({ language: z.string().max(20).optional(), source: z.string().max(50000).optional() }).optional(),
    })
    .optional(),
});
export type QuestionInput = z.infer<typeof questionInput>;

/** Type-specific checks — every question must carry its correct answer. */
export function questionErrors(q: QuestionInput): string[] {
  const e: string[] = [];
  const a = q.answer ?? {};
  const dyn = q.dynamic?.enabled;
  if (dyn) {
    if (!['INTEGER', 'NUMERICAL', 'DECIMAL', 'FORMULA'].includes(q.type)) e.push('Variable values are supported for Integer, Numerical, Decimal and Formula questions');
    e.push(...validateDynamic((q.dynamic?.variables ?? []) as VariableDef[], q.dynamic?.formula ?? ''));
    const names = (q.dynamic?.variables ?? []).map((v) => v.name);
    const used = [...`${q.title} ${q.body}`.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]);
    for (const n of names) if (!used.includes(n)) e.push(`Variable {${n}} is not used in the question text`);
    for (const u of used) if (!names.includes(u)) e.push(`Question text uses {${u}} but no such variable is defined`);
  }
  switch (q.type) {
    case 'INTEGER':
      if (!dyn && !/^[-+]?\d+$/.test((a.value ?? '').trim())) e.push('Correct answer must be an integer');
      break;
    case 'NUMERICAL':
    case 'DECIMAL':
    case 'FORMULA':
      if (!dyn && !Number.isFinite(Number((a.value ?? '').trim())) ) e.push('Correct answer must be a number');
      if (!dyn && !(a.value ?? '').trim()) e.push('Correct answer is required');
      if (q.type === 'FORMULA' && !dyn) e.push('Formula questions need variables and an answer formula');
      break;
    case 'FILL_BLANK':
    case 'OUTPUT_PREDICTION':
      if (!(a.value ?? '').trim()) e.push('Correct answer is required');
      break;
    case 'MULTI_BLANK':
      if (!a.blanks?.length) e.push('Add at least one blank with accepted answers');
      break;
    case 'SHORT_ANSWER':
      if (!(a.modelAnswer ?? '').trim() && !(a.rubric ?? '').trim()) e.push('Model answer or marking rubric is required');
      break;
    case 'SQL':
      if (!(a.sqlSetup ?? '').trim()) e.push('SQL setup (CREATE TABLE / INSERT) is required');
      if (!(a.referenceQuery ?? a.value ?? '').trim()) e.push('Reference (correct) SQL query is required');
      break;
  }
  if (CODE_TYPES.includes(q.type as any)) {
    if (!q.coding?.languages?.length) e.push('Select at least one allowed language');
    const tcs = q.coding?.testCases ?? [];
    if (!tcs.length) e.push('Add at least one test case');
    if (tcs.length && !tcs.some((t) => !t.hidden)) e.push('Add at least one public sample test case');
    if (tcs.length && !tcs.some((t) => t.hidden)) e.push('Add at least one hidden test case');
    if (q.type !== 'CODING' && !Object.values(q.coding?.starterCode ?? {}).some((s) => s.trim())) e.push('Provide the starter (buggy/incomplete) code');
  }
  return e;
}

/** "d=60..300 step 10; t=2|3|4; g=9.8" → VariableDef[] (used by Excel import). */
export function parseVariableSpec(spec: string): VariableDef[] {
  return spec
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
      if (!m) throw new Error(`Invalid variable "${part}"`);
      const [, name, rhs] = m;
      const r = rhs.match(/^(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)(?:\s+step\s+([\d.]+))?$/i);
      if (r) {
        const step = r[3] ? Number(r[3]) : 1;
        const decimals = (String(step).split('.')[1] ?? '').length;
        return { name, mode: 'range', min: Number(r[1]), max: Number(r[2]), step, decimals } as VariableDef;
      }
      if (rhs.includes('|')) return { name, mode: 'list', values: rhs.split('|').map((x) => Number(x.trim())) } as VariableDef;
      return { name, mode: 'fixed', value: Number(rhs) } as VariableDef;
    });
}
