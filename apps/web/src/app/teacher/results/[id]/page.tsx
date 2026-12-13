'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Send, EyeOff, FileDown, FileSpreadsheet, GitCompare } from 'lucide-react';
import { Button, Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Stat, Tabs, Modal, useToast, useConfirm, statusTone } from '@/components/ui';
import { BarsChart } from '@/components/Charts';
import { AssessmentLeaderboard } from '@/components/Leaderboard';
import { useApi } from '@/lib/useApi';
import { api, download } from '@/lib/api';
import { fmtDateTime, fmtDur, pct, STATUS_LABEL, TYPE_LABEL } from '@/lib/format';

export default function AssessmentResults() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: d, error, loading, reload } = useApi<any>(`/results/assessments/${id}`);
  const [tab, setTab] = useState('students');
  const [sim, setSim] = useState<any>(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !d) return <LoadingBlock rows={8} />;
  const s = d.summary;
  const publish = async (publish: boolean) => {
    const ok = await confirm({ title: publish ? 'Publish results to students?' : 'Withhold published results?', message: publish ? (d.assessment.resultMode === 'AFTER_REVIEW' ? 'Only reviewed attempts are published (approve each attempt first).' : 'Auto-evaluated and reviewed attempts are published.') : 'Students will no longer see their results.' });
    if (!ok) return;
    try { const r = await api.post(`/results/assessments/${id}/publish`, { publish }); toast(publish ? `Published ${r.published}${r.blockedNeedsManual ? ` · ${r.blockedNeedsManual} still need manual marks` : ''}` : `Withheld ${r.withheld}`); reload(); } catch (e: any) { toast(e.message, 'error'); }
  };
  const hasCode = d.questionStats.some((q: any) => ['CODING', 'DEBUGGING', 'CODE_COMPLETION'].includes(q.type));
  return (
    <>
      <PageHeader title={d.assessment.title} subtitle={`Results & evaluation · result mode: ${({ INSTANT: 'instant', AFTER_END: 'after exam ends', AFTER_REVIEW: 'after teacher review' } as any)[d.assessment.resultMode]}`} actions={<>
        <Button onClick={() => publish(true)} data-testid="publish-results"><Send className="h-4 w-4" /> Publish results</Button>
        <Button variant="outline" onClick={() => publish(false)}><EyeOff className="h-4 w-4" /> Withhold</Button>
        <Button variant="outline" onClick={() => download(`/reports/generate?kind=ASSESSMENT&assessmentId=${id}&format=pdf`)}><FileDown className="h-4 w-4" /> PDF</Button>
        <Button variant="outline" onClick={() => download(`/reports/generate?kind=ASSESSMENT&assessmentId=${id}&format=xlsx`)}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
        {hasCode && <Button variant="ghost" onClick={async () => setSim(await api.get(`/results/assessments/${id}/similarity?min=0.5`))}><GitCompare className="h-4 w-4" /> Code similarity</Button>}
      </>} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="Submissions" value={s.totalSubmissions} /><Stat label="Pending evaluation" value={s.pendingEvaluations} tone="amber" /><Stat label="Auto-evaluated" value={s.autoEvaluated} tone="green" /><Stat label="Published" value={s.published} tone="blue" />
        <Stat label="Highest" value={s.highest ?? '—'} tone="green" /><Stat label="Lowest" value={s.lowest ?? '—'} tone="amber" /><Stat label="Average" value={`${s.average ?? '—'} (${pct(s.averagePct)})`} /><Stat label="Pass %" value={pct(s.passPercentage)} />
      </div>
      <Card>
        <div className="px-4 pt-2"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'students', label: 'Students' }, { value: 'questions', label: 'Question-wise performance' }, { value: 'leaderboard', label: 'Leaderboard' }]} /></div>
        {tab === 'leaderboard' ? <div className="p-4"><AssessmentLeaderboard assessmentId={String(d.assessment.id)} /></div> : tab === 'students' ? (
          <Table rows={d.rows} testId="results-table" cols={[
            { key: 'rollNumber', label: 'Roll No.' },
            { key: 'name', label: 'Student', render: (r: any) => <Link className="text-indigo hover:underline" href={`/teacher/results/attempt/${r.attemptId}`}>{r.name}</Link> },
            { key: 'status', label: 'Status', render: (r: any) => <Badge tone={statusTone(r.status)}>{STATUS_LABEL[r.status]}{r.submitReason && r.status === 'AUTO_SUBMITTED' ? ` · ${r.submitReason.replace(/_/g, ' ').toLowerCase()}` : ''}</Badge> },
            { key: 'score', label: 'Score', align: 'right', render: (r: any) => r.score != null ? `${r.score} / ${r.maxScore}` : '—' },
            { key: 'pct', label: '%', align: 'right', render: (r: any) => pct(r.pct) },
            { key: 'ag', label: 'Academic grade', render: (r: any) => r.academicGrade ?? '—' },
            { key: 'eg', label: 'Engagement', render: (r: any) => (r.engagement ? <span title={`Engagement score ${r.engagement.score}/100 — shown separately, never changes marks`}>{r.engagement.grade}</span> : '—') },
            { key: 'evalStatus', label: 'Evaluation', render: (r: any) => <Badge tone={r.evalStatus === 'NEEDS_MANUAL' ? 'amber' : r.evalStatus === 'REVIEWED' ? 'green' : 'gray'}>{r.evalStatus.replace(/_/g, ' ').toLowerCase()}</Badge> },
            { key: 'pub', label: 'Result', render: (r: any) => r.resultPublished ? <Badge tone="green">Published</Badge> : <Badge>Hidden</Badge> },
            { key: 'flags', label: 'Flags', align: 'right' },
            { key: 'sup', label: '', render: (r: any) => r.needsSupport ? <Badge tone="red">Needs support</Badge> : null },
          ]} />
        ) : (
          <>
            <div className="p-4"><BarsChart data={d.questionStats.map((q: any) => ({ q: `Q${q.qIndex + 1}`, correct: q.correctRate, skipped: q.skipRate }))} x="q" bars={[{ key: 'correct', name: 'Correct %', color: '#479C55' }, { key: 'skipped', name: 'Skipped %', color: '#D97706' }]} unit="%" /></div>
            <Table rows={d.questionStats} cols={[
              { key: 'q', label: '#', render: (q: any) => `Q${q.qIndex + 1}` }, { key: 'title', label: 'Question', render: (q: any) => <span className="line-clamp-1 max-w-xs">{q.title}</span> },
              { key: 'type', label: 'Type', render: (q: any) => TYPE_LABEL[q.type] }, { key: 'topic', label: 'Topic' },
              { key: 'correctRate', label: 'Correct', align: 'right', render: (q: any) => pct(q.correctRate) }, { key: 'skipRate', label: 'Skipped', align: 'right', render: (q: any) => pct(q.skipRate) },
              { key: 'averageMarks', label: 'Avg marks', align: 'right' }, { key: 'averageTimeSec', label: 'Avg time', align: 'right', render: (q: any) => fmtDur(q.averageTimeSec) },
              { key: 'testCasePassRate', label: 'Test pass', align: 'right', render: (q: any) => q.testCasePassRate != null ? pct(q.testCasePassRate) : '—' },
              { key: 'pendingManual', label: 'Pending', align: 'right' },
            ]} />
          </>
        )}
      </Card>
      <Modal open={!!sim} onClose={() => setSim(null)} title="Code similarity (for teacher review)" size="xl">
        <p className="mb-3 text-xs text-ink-muted">{sim?.note}</p>
        <Table rows={sim?.pairs ?? []} rowKey={(_, i) => String(i)} cols={[{ key: 'a', label: 'Student A', render: (p: any) => `${p.a.roll} ${p.a.name}` }, { key: 'b', label: 'Student B', render: (p: any) => `${p.b.roll} ${p.b.name}` }, { key: 'similarityPct', label: 'Similarity', align: 'right', render: (p: any) => `${p.similarityPct}%` }, { key: 'm', label: 'Matching lines', render: (p: any) => <pre className="max-w-md whitespace-pre-wrap text-[10px]">{p.matchingLines.slice(0, 5).join('\n')}</pre> }]} />
      </Modal>
    </>
  );
}
