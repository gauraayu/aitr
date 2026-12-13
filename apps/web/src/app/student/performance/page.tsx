'use client';
import { Award, CheckCircle2, Circle, Trophy } from 'lucide-react';
import { Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Stat, Table, Badge } from '@/components/ui';
import { BarsChart, LinesChart } from '@/components/Charts';
import { useApi } from '@/lib/useApi';
import { pct } from '@/lib/format';

const GRADE_NUM: Record<string, number> = { 'A+': 95, A: 85, B: 75, C: 65, 'Requires Review': 50 };

export default function Page() {
  const { data: d, error, loading, reload } = useApi<any>('/exam/my/dashboard');
  const { data: ach } = useApi<any>('/exam/my/achievements');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !d) return <LoadingBlock />;
  const trend = d.gradeTrend ?? [];
  return (
    <>
      <PageHeader title="My Performance & Grades" subtitle="Academic grade comes from marks. Engagement grade is shown separately and never changes marks or rank." />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total assessments" value={d.completed.length} />
        <Stat label="Published results" value={trend.length} />
        <Stat label="Subjects covered" value={d.subjectPerformance.length} />
        <Stat label="Average marks" value={pct(d.averagePct)} tone="green" />
        <Stat label="Academic grade" value={d.academicGrade ?? '—'} tone="indigo" />
        <Stat label="Engagement grade" value={d.engagementGrade ?? '—'} tone="blue" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader title="Academic performance trend" /><div className="p-4"><LinesChart data={trend.map((t: any) => ({ t: t.title?.slice(0, 14), pct: t.percentage }))} x="t" lines={[{ key: 'pct', name: 'Marks %' }]} unit="%" /></div></Card>
        <Card><CardHeader title="Engagement grade trend" subtitle="A+ · A · B · C · Requires review" /><div className="p-4"><LinesChart data={trend.map((t: any) => ({ t: t.title?.slice(0, 14), e: t.engagementScore }))} x="t" lines={[{ key: 'e', name: 'Engagement score' }]} /></div></Card>
        <Card><CardHeader title="Subject-wise comparison" /><div className="p-4"><BarsChart data={d.subjectPerformance} x="subject" bars={[{ key: 'averagePct', name: 'Average %' }]} unit="%" /></div></Card>
        <Card>
          <CardHeader title="Achievements" icon={<Trophy className="h-4 w-4" />} subtitle={ach ? `Top-3 finishes: ${ach.podiumFinishes}` : undefined} />
          {!ach ? <LoadingBlock rows={3} /> : (
            <ul className="divide-y divide-ink-line" data-testid="achievements">{ach.items.map((x: any) => (
              <li key={x.key} className="flex items-start gap-3 px-5 py-3">
                {x.earned ? <Award className="mt-0.5 h-5 w-5 text-amber-500" /> : <Circle className="mt-0.5 h-5 w-5 text-ink-line" />}
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-indigo-navy">{x.title} {x.earned && <Badge tone="amber">Earned</Badge>}</p><p className="text-xs text-ink-muted">{x.criteria}</p></div>
                <span className="shrink-0 text-xs text-ink-muted">{x.detail}</span>
              </li>
            ))}</ul>
          )}
        </Card>
      </div>
      <Card className="mt-6"><CardHeader title="Grades per assessment" icon={<CheckCircle2 className="h-4 w-4" />} />
        <Table compact rows={trend} rowKey={(r: any) => r.attemptId} testId="grade-table" cols={[
          { key: 'title', label: 'Assessment' }, { key: 'subject', label: 'Subject' }, { key: 'percentage', label: 'Marks %', align: 'right', render: (r: any) => `${r.percentage}%` },
          { key: 'academicGrade', label: 'Academic grade' }, { key: 'engagementGrade', label: 'Engagement grade', render: (r: any) => <Badge tone={GRADE_NUM[r.engagementGrade] >= 80 ? 'green' : GRADE_NUM[r.engagementGrade] >= 60 ? 'amber' : 'red'}>{r.engagementGrade}</Badge> },
        ]} />
      </Card>
    </>
  );
}
