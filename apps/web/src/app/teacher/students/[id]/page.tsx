'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FileDown } from 'lucide-react';
import { Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Stat, Table, Badge, Button, statusTone } from '@/components/ui';
import { LinesChart } from '@/components/Charts';
import { useApi } from '@/lib/useApi';
import { download } from '@/lib/api';
import { fmtDateTime, fmtDur, pct, STATUS_LABEL } from '@/lib/format';

export default function StudentProfile() {
  const { id } = useParams<{ id: string }>();
  const { data: d, error, loading, reload } = useApi<any>(`/students/${id}/profile`);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !d) return <LoadingBlock rows={8} />;
  const s = d.student;
  const t = d.proctoring.totals;
  return (
    <>
      <PageHeader title={s.name} subtitle={`${s.student?.rollNumber ?? ''} · ${[s.student?.branch, s.student?.semester && `Sem ${s.student.semester}`, s.student?.section].filter(Boolean).join(' · ')} · ${s.email ?? ''}`} actions={<Button variant="outline" onClick={() => download(`/reports/generate?kind=STUDENT&studentId=${id}&period=semester&format=pdf`)}><FileDown className="h-4 w-4" /> Student report (PDF)</Button>} />
      <h2 className="mb-3 text-sm font-semibold text-indigo-navy">Academic performance</h2>
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Assessments" value={d.academic.attempts.length} />
        <Stat label="Average" value={pct(d.academic.averagePct)} tone="green" />
        <Stat label="Highest" value={pct(d.academic.highestPct)} tone="blue" />
        <Stat label="Lowest" value={pct(d.academic.lowestPct)} tone="amber" />
        <Stat label="Coding test-case success" value={pct(d.academic.codingSuccessRate)} />
      </div>
      <h2 className="mb-3 text-sm font-semibold text-indigo-navy">Proctoring activity <span className="font-normal text-ink-muted">(kept separate from marks; flags are for review only)</span></h2>
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Total inactivity" value={fmtDur(t.inactivitySec)} tone="amber" />
        <Stat label="Tab switches" value={t.tabSwitches} tone="red" />
        <Stat label="Full-screen exits" value={t.fullscreenExits} tone="red" />
        <Stat label="Copy-paste attempts" value={t.clipboard} tone="red" />
        <Stat label="Auto-submissions" value={t.autoSubmissions} tone="purple" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader title="Marks trend" /><div className="p-4"><LinesChart data={d.academic.attempts.filter((a: any) => a.maxScore).slice().reverse().map((a: any) => ({ t: a.assessment?.title?.slice(0, 14), pct: Math.round((a.score / a.maxScore) * 1000) / 10 }))} x="t" lines={[{ key: 'pct', name: '%' }]} unit="%" /></div></Card>
        <Card><CardHeader title="Recent flags" />
          <Table compact rows={d.proctoring.recentFlags.slice(0, 12)} cols={[{ key: 'at', label: 'Time', render: (r: any) => fmtDateTime(r.at) }, { key: 'type', label: 'Type', render: (r: any) => <Badge tone="red">{r.type.replace(/_/g, ' ')}</Badge> }, { key: 'reviewStatus', label: 'Review', render: (r: any) => r.reviewStatus?.replace(/_/g, ' ') }]} />
        </Card>
      </div>
      <Card className="mt-6"><CardHeader title="Assessment history" />
        <Table rows={d.academic.attempts} cols={[
          { key: 't', label: 'Assessment', render: (a: any) => <Link className="text-indigo hover:underline" href={`/teacher/results/attempt/${a.id}`}>{a.assessment?.title}</Link> },
          { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> },
          { key: 'submittedAt', label: 'Submitted', render: (a: any) => fmtDateTime(a.submittedAt) },
          { key: 'score', label: 'Score', align: 'right', render: (a: any) => a.score != null ? `${a.score} / ${a.maxScore}` : '—' },
          { key: 'pub', label: 'Result', render: (a: any) => a.resultPublished ? <Badge tone="green">Published</Badge> : <Badge>Not published</Badge> },
        ]} />
      </Card>
    </>
  );
}
