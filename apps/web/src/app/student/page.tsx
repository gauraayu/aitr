'use client';
import Link from 'next/link';
import { KeyRound, CalendarClock, PlayCircle, CheckCircle2, Award, TrendingUp } from 'lucide-react';
import { Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Stat, Table, Badge, Empty, Button, statusTone } from '@/components/ui';
import { JoinBox } from '@/components/JoinBox';
import { BarsChart } from '@/components/Charts';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, pct, STATUS_LABEL } from '@/lib/format';

export default function StudentHome() {
  const { me } = useAuth();
  const { data: d, error, loading, reload } = useApi<any>('/exam/my/dashboard');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const results = d ? d.completed.filter((c: any) => c.resultPublished) : [];
  return (
    <>
      <PageHeader hero title={`Welcome, ${me?.name}`}
        subtitle={[me?.student?.enrollmentNumber && `Enrollment ${me.student.enrollmentNumber}`, me?.student?.rollNumber && `Roll ${me.student.rollNumber}`, [me?.student?.course, me?.student?.branch].filter(Boolean).join(' '), me?.student?.semester && `Semester ${me.student.semester}`, me?.student?.section && `Section ${me.student.section}`].filter(Boolean).join(' · ') || 'Your assessments and results'}
        actions={<Link href="/student/join"><Button><KeyRound className="h-4 w-4" /> Join assessment</Button></Link>}
      />
      {loading || !d ? <LoadingBlock rows={6} /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Active now" value={d.active.length} icon={<PlayCircle />} tone="green" hint={d.active.length ? 'Continue where you left off' : 'No test in progress'} />
            <Stat label="Upcoming" value={d.upcoming.length + d.available.length} icon={<CalendarClock />} tone="blue" hint="Scheduled or open to join" href="/student/upcoming" />
            <Stat label="Results published" value={results.length} icon={<Award />} tone="indigo" hint="Marks released by teachers" href="/student/results" />
            <Stat label="Average marks" value={pct(d.averagePct)} icon={<TrendingUp />} tone="cyan" hint="Across published results" href="/student/performance" />
          </div>
          {d.active.length > 0 && <Card className="border-[#C9E7CF]"><CardHeader title="Continue your examination" />
            <div className="px-2 pb-2">{d.active.map((a: any) => <Link key={a.id} href={`/exam/${a.id}`} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 hover:bg-[#F5F7FA] dark:hover:bg-white/[.03]"><span className="min-w-0 truncate text-[13px] font-medium">{a.assessment?.title}</span><span className="flex shrink-0 items-center gap-2"><Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge><Button size="sm">Open</Button></span></Link>)}</div></Card>}
          <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-5">
              <Card><CardHeader title="Upcoming & available assessments" />
                <Table rows={[...d.available, ...d.upcoming]} empty={<Empty title="No assessments scheduled" />} cols={[{ key: 'title', label: 'Assessment', render: (a: any) => <span className="font-medium">{a.title}</span> }, { key: 'c', label: 'Class', render: (a: any) => a.classroomId?.name }, { key: 'startAt', label: 'When', render: (a: any) => a.startAt ? fmtDateTime(a.startAt) : 'Teacher will start' }, { key: 'durationMin', label: 'Duration', align: 'right', render: (a: any) => `${a.durationMin} min` }]} /></Card>
              <Card><CardHeader title="Subject-wise performance" /><div className="p-4 pt-2"><BarsChart data={d.subjectPerformance} x="subject" bars={[{ key: 'averagePct', name: 'Average %' }]} unit="%" /></div></Card>
            </div>
            <div className="min-w-0 space-y-5">
              <Card><CardHeader title="Join an assessment" subtitle="Enter the code shared by your teacher" /><div className="px-5 pb-5 pt-2"><JoinBox /></div></Card>
              <Card><CardHeader title="Latest results" actions={<Link href="/student/results" className="text-[13px] text-indigo hover:underline">All</Link>} />
                {results.length ? <div className="px-2 pb-3">{results.slice(0, 5).map((a: any) => <Link key={a.id} href={`/student/results/${a.id}`} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-[#F5F7FA] dark:hover:bg-white/[.03]"><span className="min-w-0 truncate text-[13px]">{a.assessment?.title}</span><span className="shrink-0 text-[13px] font-medium tabular-nums text-indigo-navy">{a.score} / {a.maxScore}</span></Link>)}</div> : <Empty title="No published results yet" />}
              </Card>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
