'use client';
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';
import { Plus, Trash2, ImagePlus, Wand2, FlaskConical } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, Toggle, Badge, useToast, cx } from './ui';
import { api } from '@/lib/api';
import { TYPE_LABEL } from '@/lib/format';

export const LANGS = ['python', 'c', 'cpp', 'java', 'javascript'];
const CODE = ['CODING', 'DEBUGGING', 'CODE_COMPLETION'];
const NUMERIC = ['INTEGER', 'NUMERICAL', 'DECIMAL', 'FORMULA'];

export const emptyQuestion = () => ({
  type: 'INTEGER', title: '', body: '', imageUrl: '', subject: '', unit: '', topic: '', difficulty: 'MEDIUM', marks: 1, estimatedSeconds: undefined as number | undefined, bank: '',
  answer: { value: '', alternatives: [] as string[], caseSensitive: false, tolerance: 0, precision: undefined as number | undefined, blanks: [{ accepted: [''] }] as any[], modelAnswer: '', rubric: '', explanation: '', partialMarks: true, sqlSetup: '', referenceQuery: '' },
  dynamic: { enabled: false, variables: [{ name: 'a', mode: 'range', min: 1, max: 10, step: 1, decimals: 0 }] as any[], formula: '', sameForAll: false },
  coding: { languages: ['python'], starterCode: {} as Record<string, string>, inputFormat: '', outputFormat: '', constraints: '', timeLimitMs: 2000, memoryMb: 128, testCases: [{ input: '', expectedOutput: '', hidden: false }, { input: '', expectedOutput: '', hidden: true }] as any[] },
});

/** Converts the editor state into the API payload (only fields relevant to the type). */
export function toPayload(q: any) {
  const p: any = { type: q.type, title: q.title, body: q.body, imageUrl: q.imageUrl || undefined, subject: q.subject || undefined, unit: q.unit || undefined, topic: q.topic || undefined, difficulty: q.difficulty, marks: Number(q.marks), estimatedSeconds: q.estimatedSeconds || undefined, bank: q.bank || undefined };
  const a = q.answer ?? {};
  p.answer = { explanation: a.explanation || undefined, partialMarks: a.partialMarks };
  if (['INTEGER', 'NUMERICAL', 'DECIMAL', 'FILL_BLANK', 'OUTPUT_PREDICTION', 'FORMULA'].includes(q.type)) {
    Object.assign(p.answer, { value: a.value, alternatives: (a.alternatives ?? []).filter(Boolean), caseSensitive: !!a.caseSensitive });
    if (['NUMERICAL', 'DECIMAL', 'FORMULA'].includes(q.type)) Object.assign(p.answer, { tolerance: Number(a.tolerance) || 0, precision: a.precision === '' || a.precision === undefined || a.precision === null ? undefined : Number(a.precision) });
  }
  if (q.type === 'MULTI_BLANK') p.answer.blanks = (a.blanks ?? []).map((b: any) => ({ accepted: (b.accepted ?? []).map((x: string) => x.trim()).filter(Boolean), marks: b.marks ? Number(b.marks) : undefined }));
  if (q.type === 'SHORT_ANSWER') Object.assign(p.answer, { modelAnswer: a.modelAnswer, rubric: a.rubric });
  if (q.type === 'SQL') Object.assign(p.answer, { sqlSetup: a.sqlSetup, referenceQuery: a.referenceQuery });
  if (NUMERIC.includes(q.type) && q.dynamic?.enabled) p.dynamic = { enabled: true, formula: q.dynamic.formula, sameForAll: !!q.dynamic.sameForAll, variables: q.dynamic.variables.map((v: any) => ({ ...v, values: typeof v.values === 'string' ? v.values.split(',').map((x: string) => Number(x.trim())).filter((x: number) => !Number.isNaN(x)) : v.values })) };
  if (CODE.includes(q.type)) p.coding = { ...q.coding, starterCode: Object.fromEntries(Object.entries(q.coding.starterCode ?? {}).filter(([, v]) => (v as string)?.trim())) };
  return p;
}

export function fromServer(q: any) {
  const e = emptyQuestion();
  return {
    ...e,
    ...q,
    answer: { ...e.answer, ...(q.answer ?? {}), blanks: q.answer?.blanks?.length ? q.answer.blanks : e.answer.blanks },
    dynamic: { ...e.dynamic, ...(q.dynamic ?? {}), variables: q.dynamic?.variables?.length ? q.dynamic.variables.map((v: any) => ({ ...v, values: Array.isArray(v.values) ? v.values.join(', ') : v.values })) : e.dynamic.variables },
    coding: { ...e.coding, ...(q.coding ?? {}), starterCode: q.coding?.starterCode ?? {}, testCases: q.coding?.testCases?.length ? q.coding.testCases : e.coding.testCases },
  };
}

export function QuestionEditor({ value, onChange }: { value: any; onChange: (q: any) => void }) {
  const q = value;
  const toast = useToast();
  const set = (patch: any) => onChange({ ...q, ...patch });
  const setA = (patch: any) => onChange({ ...q, answer: { ...q.answer, ...patch } });
  const setD = (patch: any) => onChange({ ...q, dynamic: { ...q.dynamic, ...patch } });
  const setC = (patch: any) => onChange({ ...q, coding: { ...q.coding, ...patch } });
  const [preview, setPreview] = useState<any[] | null>(null);
  const [verify, setVerify] = useState<{ lang: string; src: string; out?: any; busy?: boolean }>(() => ({ lang: value?.coding?.referenceSolution?.language ?? 'python', src: value?.coding?.referenceSolution?.source ?? '' }));
  const [uploading, setUploading] = useState(false);

  const upload = async (f: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', f);
      const r = await api.upload('/questions/images', fd);
      set({ imageUrl: r.url });
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Question type" required className="sm:col-span-2">
          <Select value={q.type} onChange={(e) => set({ type: e.target.value })} data-testid="q-type">
            {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Marks" required><Input type="number" min={0} step="0.5" value={q.marks} onChange={(e) => set({ marks: e.target.value })} data-testid="q-marks" /></Field>
        <Field label="Difficulty"><Select value={q.difficulty} onChange={(e) => set({ difficulty: e.target.value })}><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></Select></Field>
      </div>
      <Field label="Question" required hint={q.dynamic?.enabled ? 'Write variables in curly braces, e.g. "A train goes {d} km in {t} hours".' : undefined}>
        <Input value={q.title} onChange={(e) => set({ title: e.target.value })} data-testid="q-title" placeholder="Question title / statement" />
      </Field>
      <Field label={CODE.includes(q.type) ? 'Problem statement' : 'Description (optional)'}>
        <Textarea value={q.body} onChange={(e) => set({ body: e.target.value })} rows={3} data-testid="q-body" />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-indigo/40 px-3 py-2 text-sm text-indigo hover:bg-indigo-soft">
          <ImagePlus className="h-4 w-4" /> {uploading ? 'Uploading…' : q.imageUrl ? 'Replace image' : 'Add image (diagram, graph, code screenshot)'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="q-image" />
        </label>
        {q.imageUrl && (
          <div className="flex items-center gap-2">
            <img src={q.imageUrl} alt="Question" className="h-16 rounded border border-ink-line object-contain" />
            <Button size="sm" variant="ghost" onClick={() => set({ imageUrl: '' })}>Remove</Button>
          </div>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Subject"><Input value={q.subject ?? ''} onChange={(e) => set({ subject: e.target.value })} /></Field>
        <Field label="Unit"><Input value={q.unit ?? ''} onChange={(e) => set({ unit: e.target.value })} /></Field>
        <Field label="Topic"><Input value={q.topic ?? ''} onChange={(e) => set({ topic: e.target.value })} /></Field>
        <Field label="Est. solving time (s)"><Input type="number" value={q.estimatedSeconds ?? ''} onChange={(e) => set({ estimatedSeconds: e.target.value ? Number(e.target.value) : undefined })} /></Field>
      </div>

      {/* ---------- Answer section ---------- */}
      <div className="rounded-xl border border-gog/30 bg-gog-soft/40 p-4">
        <p className="mb-3 text-sm font-semibold text-green-900">Correct answer</p>

        {NUMERIC.includes(q.type) && (
          <div className="mb-3 rounded-lg border border-ink-line bg-white p-3">
            <Toggle checked={!!q.dynamic?.enabled} onChange={(v) => setD({ enabled: v })} label="Different numbers for each student" description="Use variables in the question and an answer formula. The system computes each student's correct answer." />
            {q.dynamic?.enabled && (
              <div className="mt-2 space-y-2">
                {q.dynamic.variables.map((v: any, i: number) => (
                  <div key={i} className="grid grid-cols-12 items-end gap-2">
                    <Field label="Name" className="col-span-2"><Input value={v.name} onChange={(e) => { const vs = [...q.dynamic.variables]; vs[i] = { ...v, name: e.target.value }; setD({ variables: vs }); }} data-testid={`var-name-${i}`} /></Field>
                    <Field label="Values" className="col-span-3"><Select value={v.mode} onChange={(e) => { const vs = [...q.dynamic.variables]; vs[i] = { ...v, mode: e.target.value }; setD({ variables: vs }); }}><option value="range">Range</option><option value="list">List</option><option value="fixed">Fixed single value</option></Select></Field>
                    {v.mode === 'range' && (<>
                      <Field label="Min" className="col-span-2"><Input type="number" value={v.min ?? ''} onChange={(e) => { const vs = [...q.dynamic.variables]; vs[i] = { ...v, min: Number(e.target.value) }; setD({ variables: vs }); }} data-testid={`var-min-${i}`} /></Field>
                      <Field label="Max" className="col-span-2"><Input type="number" value={v.max ?? ''} onChange={(e) => { const vs = [...q.dynamic.variables]; vs[i] = { ...v, max: Number(e.target.value) }; setD({ variables: vs }); }} data-testid={`var-max-${i}`} /></Field>
                      <Field label="Step" className="col-span-2"><Input type="number" value={v.step ?? 1} onChange={(e) => { const vs = [...q.dynamic.variables]; const step = Number(e.target.value); vs[i] = { ...v, step, decimals: (String(step).split('.')[1] ?? '').length }; setD({ variables: vs }); }} /></Field>
                    </>)}
                    {v.mode === 'list' && <Field label="Comma separated" className="col-span-6"><Input value={Array.isArray(v.values) ? v.values.join(', ') : v.values ?? ''} onChange={(e) => { const vs = [...q.dynamic.variables]; vs[i] = { ...v, values: e.target.value }; setD({ variables: vs }); }} placeholder="2, 3, 4, 5" /></Field>}
                    {v.mode === 'fixed' && <Field label="Value" className="col-span-6"><Input type="number" value={v.value ?? ''} onChange={(e) => { const vs = [...q.dynamic.variables]; vs[i] = { ...v, value: Number(e.target.value) }; setD({ variables: vs }); }} /></Field>}
                    <button className="col-span-1 mb-2 text-ink-muted hover:text-bad" aria-label="Remove variable" onClick={() => setD({ variables: q.dynamic.variables.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setD({ variables: [...q.dynamic.variables, { name: String.fromCharCode(97 + q.dynamic.variables.length), mode: 'range', min: 1, max: 10, step: 1, decimals: 0 }] })}><Plus className="h-3.5 w-3.5" /> Add variable</Button>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Answer formula" required hint="e.g. d / t, 0.5 * m * v^2, sqrt(a^2 + b^2)" className="sm:col-span-2"><Input value={q.dynamic.formula} onChange={(e) => setD({ formula: e.target.value })} data-testid="q-formula" /></Field>
                  <div className="pt-5"><Toggle checked={!!q.dynamic.sameForAll} onChange={(v) => setD({ sameForAll: v })} label="Same values for all students" /></div>
                </div>
                <Button size="sm" variant="secondary" onClick={async () => { try { setPreview((await api.post('/questions/preview-dynamic', toPayload(q))).samples); } catch (e: any) { toast(e.message, 'error'); } }}><Wand2 className="h-3.5 w-3.5" /> Preview 5 students</Button>
                {preview && (
                  <div className="rounded-lg border border-ink-line bg-ink-bg p-2 text-xs" data-testid="dyn-preview">
                    {preview.map((s, i) => <div key={i} className="flex justify-between gap-3 border-b border-ink-line/60 py-1 last:border-0"><span>{s.text}</span><span className="font-semibold text-indigo">= {s.answer}</span></div>)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {['INTEGER', 'NUMERICAL', 'DECIMAL', 'FILL_BLANK', 'OUTPUT_PREDICTION'].includes(q.type) && !q.dynamic?.enabled && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Correct answer" required>
              {q.type === 'OUTPUT_PREDICTION' ? <Textarea value={q.answer.value} onChange={(e) => setA({ value: e.target.value })} rows={2} className="font-mono" data-testid="q-answer" /> : <Input value={q.answer.value} onChange={(e) => setA({ value: e.target.value })} data-testid="q-answer" />}
            </Field>
            <Field label="Other acceptable answers" hint="Separate with |"><Input value={(q.answer.alternatives ?? []).join(' | ')} onChange={(e) => setA({ alternatives: e.target.value.split('|').map((s) => s.trim()) })} /></Field>
          </div>
        )}
        {['NUMERICAL', 'DECIMAL', 'FORMULA'].includes(q.type) && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Tolerance (±)" hint="0 = exact (after rounding)"><Input type="number" step="any" value={q.answer.tolerance ?? 0} onChange={(e) => setA({ tolerance: e.target.value })} /></Field>
            <Field label="Decimal precision" hint="Round correct answer to this many places"><Input type="number" min={0} max={10} value={q.answer.precision ?? ''} onChange={(e) => setA({ precision: e.target.value === '' ? undefined : Number(e.target.value) })} /></Field>
          </div>
        )}
        {['FILL_BLANK', 'OUTPUT_PREDICTION'].includes(q.type) && <Toggle checked={!!q.answer.caseSensitive} onChange={(v) => setA({ caseSensitive: v })} label="Case-sensitive matching" />}
        {q.type === 'MULTI_BLANK' && (
          <div className="space-y-2">
            {q.answer.blanks.map((b: any, i: number) => (
              <div key={i} className="grid grid-cols-12 items-end gap-2">
                <Field label={`Blank ${i + 1} accepted answers (separate with |)`} className="col-span-8"><Input value={(b.accepted ?? []).join(' | ')} onChange={(e) => { const bs = [...q.answer.blanks]; bs[i] = { ...b, accepted: e.target.value.split('|') }; setA({ blanks: bs }); }} data-testid={`blank-${i}`} /></Field>
                <Field label="Marks (optional)" className="col-span-3"><Input type="number" value={b.marks ?? ''} onChange={(e) => { const bs = [...q.answer.blanks]; bs[i] = { ...b, marks: e.target.value }; setA({ blanks: bs }); }} /></Field>
                <button className="col-span-1 mb-2 text-ink-muted hover:text-bad" aria-label="Remove blank" onClick={() => setA({ blanks: q.answer.blanks.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setA({ blanks: [...q.answer.blanks, { accepted: [''] }] })}><Plus className="h-3.5 w-3.5" /> Add blank</Button>
            <Toggle checked={q.answer.partialMarks !== false} onChange={(v) => setA({ partialMarks: v })} label="Partial marks per blank" />
          </div>
        )}
        {q.type === 'SHORT_ANSWER' && (
          <div className="grid gap-3">
            <Field label="Model answer" required><Textarea value={q.answer.modelAnswer} onChange={(e) => setA({ modelAnswer: e.target.value })} data-testid="q-model" /></Field>
            <Field label="Marking rubric"><Textarea value={q.answer.rubric} onChange={(e) => setA({ rubric: e.target.value })} rows={2} /></Field>
            <p className="text-xs text-ink-muted">Short answers are evaluated manually by the teacher.</p>
          </div>
        )}
        {q.type === 'SQL' && (
          <div className="grid gap-3">
            <Field label="Database setup (CREATE TABLE / INSERT)" required><Textarea className="font-mono text-xs" rows={4} value={q.answer.sqlSetup} onChange={(e) => setA({ sqlSetup: e.target.value })} /></Field>
            <Field label="Correct (reference) query" required hint="Student result rows are compared with this query's result"><Textarea className="font-mono text-xs" rows={2} value={q.answer.referenceQuery} onChange={(e) => setA({ referenceQuery: e.target.value })} /></Field>
          </div>
        )}
        {CODE.includes(q.type) && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {LANGS.map((l) => (
                <button key={l} type="button" onClick={() => setC({ languages: q.coding.languages.includes(l) ? q.coding.languages.filter((x: string) => x !== l) : [...q.coding.languages, l] })} className={cx('rounded-full border px-3 py-1 text-xs font-medium', q.coding.languages.includes(l) ? 'border-indigo bg-indigo text-white' : 'border-ink-line bg-white text-ink-muted')}>{l}</button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Input format"><Textarea rows={2} value={q.coding.inputFormat} onChange={(e) => setC({ inputFormat: e.target.value })} /></Field>
              <Field label="Output format"><Textarea rows={2} value={q.coding.outputFormat} onChange={(e) => setC({ outputFormat: e.target.value })} /></Field>
              <Field label="Constraints"><Textarea rows={2} value={q.coding.constraints} onChange={(e) => setC({ constraints: e.target.value })} /></Field>
              <Field label="Time limit (ms)"><Input type="number" value={q.coding.timeLimitMs} onChange={(e) => setC({ timeLimitMs: Number(e.target.value) })} /></Field>
              <Field label="Memory limit (MB)"><Input type="number" value={q.coding.memoryMb} onChange={(e) => setC({ memoryMb: Number(e.target.value) })} /></Field>
            </div>
            {q.coding.languages.map((l: string) => (
              <Field key={l} label={`Starter code — ${l}${q.type !== 'CODING' ? ' (required: buggy / incomplete code)' : ' (optional)'}`}><Textarea className="font-mono text-xs" rows={3} value={q.coding.starterCode?.[l] ?? ''} onChange={(e) => setC({ starterCode: { ...q.coding.starterCode, [l]: e.target.value } })} /></Field>
            ))}
            <div>
              <p className="mb-2 text-xs font-medium">Test cases <span className="text-ink-muted">(at least one public sample and one hidden)</span></p>
              {q.coding.testCases.map((t: any, i: number) => (
                <div key={i} className="mb-2 grid grid-cols-12 items-start gap-2">
                  <Textarea className="col-span-4 font-mono text-xs" rows={2} placeholder="Input" value={t.input} onChange={(e) => { const ts = [...q.coding.testCases]; ts[i] = { ...t, input: e.target.value }; setC({ testCases: ts }); }} data-testid={`tc-in-${i}`} />
                  <Textarea className="col-span-4 font-mono text-xs" rows={2} placeholder="Expected output" value={t.expectedOutput} onChange={(e) => { const ts = [...q.coding.testCases]; ts[i] = { ...t, expectedOutput: e.target.value }; setC({ testCases: ts }); }} data-testid={`tc-out-${i}`} />
                  <Input className="col-span-2" type="number" placeholder="Marks" value={t.marks ?? ''} onChange={(e) => { const ts = [...q.coding.testCases]; ts[i] = { ...t, marks: e.target.value ? Number(e.target.value) : undefined }; setC({ testCases: ts }); }} />
                  <label className="col-span-1 mt-2 flex items-center gap-1 text-xs"><input type="checkbox" checked={!!t.hidden} onChange={(e) => { const ts = [...q.coding.testCases]; ts[i] = { ...t, hidden: e.target.checked }; setC({ testCases: ts }); }} /> Hidden</label>
                  <button className="col-span-1 mt-2 text-ink-muted hover:text-bad" aria-label="Remove test case" onClick={() => setC({ testCases: q.coding.testCases.filter((_: any, j: number) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              <Button size="sm" variant="ghost" onClick={() => setC({ testCases: [...q.coding.testCases, { input: '', expectedOutput: '', hidden: true }] })}><Plus className="h-3.5 w-3.5" /> Add test case</Button>
            </div>
            <div className="rounded-lg border border-ink-line bg-white p-3">
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold"><FlaskConical className="h-3.5 w-3.5 text-indigo" /> Model answer / reference solution — saved with the question, never shown to students (Run tests uses the real sandbox)</p>
              <div className="flex gap-2">
                <Select className="w-36" value={verify.lang} onChange={(e) => { setVerify({ ...verify, lang: e.target.value }); setC({ referenceSolution: { language: e.target.value, source: verify.src } }); }}>{q.coding.languages.map((l: string) => <option key={l}>{l}</option>)}</Select>
                <Button size="sm" variant="secondary" loading={verify.busy} onClick={async () => { setVerify({ ...verify, busy: true }); try { const r = await api.post('/questions/verify-code', { language: verify.lang, source: verify.src, testCases: q.coding.testCases, timeLimitMs: q.coding.timeLimitMs, memoryMb: q.coding.memoryMb }); setVerify({ ...verify, busy: false, out: r }); } catch (e: any) { toast(e.message, 'error'); setVerify({ ...verify, busy: false }); } }}>Run tests</Button>
              </div>
              <Textarea className="mt-2 font-mono text-xs" rows={4} value={verify.src} onChange={(e) => { setVerify({ ...verify, src: e.target.value }); setC({ referenceSolution: { language: verify.lang, source: e.target.value } }); }} placeholder="Write or paste the correct solution here" data-testid="ref-solution" />
              {verify.out?.compileError && <pre className="mt-2 whitespace-pre-wrap rounded bg-red-50 p-2 text-xs text-red-800">{verify.out.compileError}</pre>}
              {verify.out?.results && <div className="mt-2 flex flex-wrap gap-1">{verify.out.results.map((r: any, i: number) => <Badge key={i} tone={r.passed ? 'green' : 'red'}>#{i + 1} {r.passed ? 'Passed' : r.status}</Badge>)}</div>}
            </div>
            <Toggle checked={q.answer.partialMarks !== false} onChange={(v) => setA({ partialMarks: v })} label="Partial marks by test cases passed" />
          </div>
        )}
        <Field label="Explanation (shown after results are published)" className="mt-3"><Textarea rows={2} value={q.answer.explanation ?? ''} onChange={(e) => setA({ explanation: e.target.value })} /></Field>
      </div>
    </div>
  );
}
