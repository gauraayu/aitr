'use client';
/* eslint-disable @next/next/no-img-element */
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw, PlayCircle } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Badge, Input, Textarea, Modal, useToast, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';
import { fmtDateTime, fmtDur, STATUS_LABEL, TYPE_LABEL } from '@/lib/format';

export default function AttemptReview() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data: d, error, loading, reload } = useApi<any>(`/results/attempts/${id}`);
  const [marks, setMarks] = useState<Record<number, { marks: string; feedback: string }>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [playback, setPlayback] = useState<{ q: number; revs: any[]; i: number } | null>(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !d) return <LoadingBlock rows={8} />;
  const at = d.attempt;
  const show = (v: any) => v == null ? <span className="text-ink-muted">Not answered</span> : typeof v === 'object' && !Array.isArray(v) ? <pre className="max-h-64 overflow-auto rounded bg-ink-bg p-2 text-xs">{`// ${v.language}\n${v.source}`}</pre> : Array.isArray(v) ? v.join(' | ') : <span className="whitespace-pre-wrap">{String(v)}</span>;
  return (
    <>
      <PageHeader title={`${d.student?.name} — ${d.assessment.title}`} subtitle={<span className="flex flex-wrap items-center gap-2">{d.student?.student?.rollNumber}<Badge tone={statusTone(at.status)}>{STATUS_LABEL[at.status]}</Badge>{at.submitReason && <Badge>{at.submitReason.replace(/_/g, ' ').toLowerCase()}</Badge>}Submitted {fmtDateTime(at.submittedAt)}</span>} actions={<>
        <span className="self-center text-lg font-semibold text-indigo" data-testid="attempt-score">{at.score ?? 0} / {at.maxScore ?? d.assessment.totalMarks}</span>
        <Button variant="outline" onClick={async () => { await api.post(`/results/attempts/${id}/reevaluate`); toast('Re-evaluated'); reload(); }}><RotateCcw className="h-4 w-4" /> Re-evaluate</Button>
        <Button onClick={() => setFeedback(at.teacherFeedback ?? '')} data-testid="approve-attempt"><CheckCircle2 className="h-4 w-4" /> Approve & feedback</Button>
      </>} />
      <div className="mb-4 flex flex-wrap gap-2 text-xs"><Badge>Evaluation: {at.evalStatus.replace(/_/g, ' ').toLowerCase()}</Badge><Badge tone={at.resultPublished ? 'green' : 'gray'}>{at.resultPublished ? 'Result published' : 'Result hidden'}</Badge><Badge tone="red">Flags: {at.counters?.flags ?? 0}</Badge><span className="text-ink-muted">Proctoring flags are shown separately and never change marks automatically.</span></div>
      <div className="space-y-4">
        {d.questions.map((q: any) => (
          <Card key={q.qIndex} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-muted">Q{q.qIndex + 1} · {TYPE_LABEL[q.type]} · {q.marks} marks · time {fmtDur(q.timeSpentSec)}</p>
                <p className="mt-1 font-medium">{q.title}</p>
                {q.body && <p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{q.body}</p>}
                {q.imageUrl && <img src={q.imageUrl} alt="" className="mt-2 max-h-40 rounded border" />}
                {q.variables && <p className="mt-1 text-xs text-info">Student’s values: {Object.entries(q.variables).map(([k, v]) => `${k}=${v}`).join(', ')}</p>}
              </div>
              <div className="flex items-center gap-2">{q.isCorrect === true ? <CheckCircle2 className="h-5 w-5 text-gog" /> : q.isCorrect === false ? <XCircle className="h-5 w-5 text-bad" /> : null}<span className="text-lg font-semibold" data-testid={`marks-${q.qIndex}`}>{q.marksAwarded}/{q.marks}</span></div>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div><p className="text-xs font-semibold text-ink-muted">Student answer</p><div className="mt-1 text-sm">{show(q.answer)}</div></div>
              <div><p className="text-xs font-semibold text-ink-muted">Correct answer</p><div className="mt-1 text-sm">
                {q.type === 'SHORT_ANSWER' ? <><p>{q.answerConfig?.modelAnswer}</p>{q.answerConfig?.rubric && <p className="text-xs text-ink-muted">Rubric: {q.answerConfig.rubric}</p>}</> :
                  q.type === 'MULTI_BLANK' ? q.answerConfig?.blanks?.map((b: any) => b.accepted.join(' / ')).join(' | ') :
                  q.type === 'SQL' ? <pre className="rounded bg-ink-bg p-2 text-xs">{q.answerConfig?.referenceQuery}</pre> :
                  q.testCases ? <span>{q.evalDetail?.passed ?? 0}/{q.evalDetail?.total ?? q.testCases.length} test cases passed {q.evalDetail?.status === 'COMPILE_ERROR' && <Badge tone="red">compile error</Badge>}</span> :
                  <span className="font-mono">{String(q.correctAnswer ?? '')}{q.answerConfig?.alternatives?.length ? ` (also: ${q.answerConfig.alternatives.join(', ')})` : ''}</span>}
              </div></div>
            </div>
            {q.evalDetail?.results && <div className="mt-2 flex flex-wrap gap-1">{q.evalDetail.results.map((r: any, i: number) => <Badge key={i} tone={r.status === 'PASSED' ? 'green' : 'red'}>{r.hidden ? 'Hidden' : 'Sample'} #{i + 1}: {r.status?.replace(/_/g, ' ').toLowerCase()}</Badge>)}</div>}
            {q.evalDetail?.reason && <p className="mt-2 text-xs text-warn">{q.evalDetail.reason}</p>}
            {q.codeRuns?.length > 0 && <p className="mt-2 text-xs text-ink-muted">{q.codeRuns.length} code runs during the exam · <button className="text-indigo hover:underline" onClick={async () => setPlayback({ q: q.qIndex, revs: await api.get(`/live/attempts/${id}/code-revisions?qIndex=${q.qIndex}`), i: 0 })}><PlayCircle className="inline h-3.5 w-3.5" /> Code playback</button></p>}
            {q.manualOverride?.at && <p className="mt-2 text-xs text-ink-muted">Marks changed {q.manualOverride.from} → {q.manualOverride.to} on {fmtDateTime(q.manualOverride.at)}{q.manualOverride.reason ? ` (${q.manualOverride.reason})` : ''}</p>}
            {['SUBMITTED', 'AUTO_SUBMITTED'].includes(at.status) && (
              <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-ink-line pt-3">
                {q.needsManual && <Badge tone="amber">Needs manual marks</Badge>}
                <Input type="number" className="w-24" min={0} max={q.marks} step="0.5" placeholder="Marks" value={marks[q.qIndex]?.marks ?? ''} onChange={(e) => setMarks({ ...marks, [q.qIndex]: { ...marks[q.qIndex], marks: e.target.value } })} data-testid={`manual-${q.qIndex}`} aria-label="Marks" />
                <Input className="flex-1" placeholder="Feedback (optional)" value={marks[q.qIndex]?.feedback ?? q.feedback ?? ''} onChange={(e) => setMarks({ ...marks, [q.qIndex]: { ...marks[q.qIndex], feedback: e.target.value } })} />
                <Button size="sm" variant="secondary" disabled={marks[q.qIndex]?.marks === undefined || marks[q.qIndex]?.marks === ''} onClick={async () => { try { await api.patch(`/results/attempts/${id}/answers/${q.qIndex}`, { marks: Number(marks[q.qIndex].marks), feedback: marks[q.qIndex].feedback }); toast('Marks saved'); setMarks({ ...marks, [q.qIndex]: { marks: '', feedback: '' } }); reload(); } catch (e: any) { toast(e.message, 'error'); } }} data-testid={`save-marks-${q.qIndex}`}>Save marks</Button>
              </div>
            )}
          </Card>
        ))}
      </div>
      <Modal open={feedback !== null} onClose={() => setFeedback(null)} title="Approve evaluation" footer={<Button onClick={async () => { try { await api.post(`/results/attempts/${id}/review`, { feedback, approve: true }); toast('Evaluation approved'); setFeedback(null); reload(); } catch (e: any) { toast(e.message, 'error'); } }} data-testid="approve-confirm">Approve</Button>}>
        <Textarea value={feedback ?? ''} onChange={(e) => setFeedback(e.target.value)} placeholder="Overall feedback for the student (optional)" />
      </Modal>
      <Modal open={!!playback} onClose={() => setPlayback(null)} title={`Code playback — Q${(playback?.q ?? 0) + 1}`} size="lg">
        {playback && (playback.revs.length ? <>
          <input type="range" min={0} max={playback.revs.length - 1} value={playback.i} onChange={(e) => setPlayback({ ...playback, i: Number(e.target.value) })} className="w-full" />
          <p className="text-xs text-ink-muted">Revision {playback.i + 1} of {playback.revs.length} · {fmtDateTime(playback.revs[playback.i].createdAt)}</p>
          <pre className="mt-2 max-h-96 overflow-auto rounded bg-ink-bg p-3 text-xs">{playback.revs[playback.i].source}</pre>
        </> : <p className="text-sm text-ink-muted">No revisions recorded.</p>)}
      </Modal>
    </>
  );
}
