'use client';
import Link from 'next/link';
import { Users, PlayCircle, Download, CheckCircle2, GraduationCap, CalendarDays, Clock3, BarChart3, ArrowRight, CirclePlay, RefreshCw, Search, FileCheck2, Radio, FileText, ExternalLink, AlertTriangle, Zap, FilePlus2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Stat, Table, Badge, Empty, cx } from '@/components/ui';
import { LinesChart } from '@/components/Charts';
import { useApi } from '@/lib/useApi';
import { clock, fmtDate } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { LeaderboardPodium } from '@/components/Leaderboard';

function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return n;
}

export default function TeacherHome() {
  const { me } = useAuth();
  const { data: d, error, loading, reload } = useApi<any>('/reports/teacher-dashboard');
  const now = useNow();
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const attention = d ? [
    d.live.length > 0 && { tone: 'green', text: `${d.live.length} examination${d.live.length > 1 ? 's are' : ' is'} live now`, href: `/teacher/live/${d.live[0]._id}`, cta: 'Open' },
    d.cards.pendingEvaluations > 0 && { tone: 'amber', text: `${d.cards.pendingEvaluations} answer${d.cards.pendingEvaluations > 1 ? 's' : ''} waiting for evaluation`, href: '/teacher/results', cta: 'Evaluate' },
    d.cards.flagsToReview > 0 && { tone: 'red', text: `${d.cards.flagsToReview} proctoring flag${d.cards.flagsToReview > 1 ? 's' : ''} to review`, href: '/teacher/live', cta: 'Review' },
  ].filter(Boolean) as { tone: string; text: string; href: string; cta: string }[] : [];
  const p = d?.pipeline;
  const done = p && p.total ? Math.round((p.evaluated / p.total) * 100) : 0;
  const liveA = d?.live?.[0];
  return (
    <>
      <PageHeader hero title={`Welcome, ${me?.name}`} subtitle="Manage your classes, assessments and student progress at a glance." />
      {loading || !d ? <LoadingBlock rows={8} /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="My Classrooms" value={d.cards.classrooms} icon={<Users />} tone="blue" href="/teacher/classrooms" />
            <Stat label="Total Students" value={d.cards.students} icon={<GraduationCap />} tone="indigo" href="/teacher/students" />
            <Stat label="Assessments This Week" value={d.cards.assessmentsThisWeek} icon={<CalendarDays />} tone="cyan" href="/teacher/assessments" />
            <Stat label="Pending Reviews" value={d.cards.pendingEvaluations + d.cards.flagsToReview} icon={<Clock3 />} tone="amber" hint={`${d.cards.pendingEvaluations} answers · ${d.cards.flagsToReview} flags`} href="/teacher/results" />
          </div>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.62fr)]">
            <div className="min-w-0 space-y-4">
              {/* assessment pipeline */}
              <Card data-testid="assessment-status">
                <CardHeader title="Assessment Status" icon={<BarChart3 className="h-5 w-5" />} actions={<Link href="/teacher/assessments" className="flex items-center gap-1 text-[13px] font-medium text-indigo hover:underline">View all <ArrowRight className="h-3.5 w-3.5" /></Link>} />
                <div className="px-5 pb-5 pt-2">
                  <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#E2E8F0] sm:grid-cols-5 dark:border-[#2F2F34]">
                    {[['Not Started', p.notStarted, CirclePlay, 'text-[#64748B]'], ['In Progress', p.inProgress, RefreshCw, 'text-[#2563EB]'], ['Under Review', p.underReview, Search, 'text-indigo'], ['Completed', p.completed, CheckCircle2, 'text-gog'], ['Evaluated', p.evaluated, FileCheck2, 'text-gog']].map(([label, n, Icon, c]: any, i) => (
                      <div key={label} className={cx('flex flex-col items-center gap-1 px-2 py-3 text-center', i > 0 && 'sm:border-l', 'border-[#E2E8F0] dark:border-[#2F2F34]')}>
                        <Icon className={cx('h-5 w-5', c)} strokeWidth={1.75} />
                        <span className="text-[20px] font-bold leading-6 text-indigo-navy">{n}</span>
                        <span className="text-[12px] text-[#475569]">{label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E9EEF5] dark:bg-white/10"><div className="h-full rounded-full bg-gog transition-[width] duration-700" style={{ width: `${done}%` }} /></div>
                    <span className="shrink-0 text-[12px] text-[#475569]">{done}% evaluated</span>
                  </div>
                </div>
              </Card>

              {/* live examination */}
              <Card>
                <CardHeader title="Live Examination" icon={<Radio className="h-5 w-5" />} actions={<Link href={liveA ? `/teacher/live/${liveA._id}` : '/teacher/live'} className="flex items-center gap-1 text-[13px] font-medium text-indigo hover:underline">View live room <ArrowRight className="h-3.5 w-3.5" /></Link>} />
                <div className="px-5 pb-5 pt-2">
                  {liveA ? (
                    <div className="rounded-lg border border-[#E2E8F0] dark:border-[#2F2F34]">
                      <div className="flex flex-wrap items-center gap-3 border-b border-[#EEF2F6] px-4 py-3 dark:border-[#28282C]">
                        <span className="flex items-center gap-1.5 rounded-md bg-[#E02424] px-2 py-0.5 text-[11px] font-bold tracking-wide text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />LIVE</span>
                        <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold text-indigo-navy">{liveA.title}</p><p className="truncate text-[12px] text-ink-muted">{liveA.classroomName ?? ''}</p></div>
                        <span className="rounded-md bg-[#EEF7F0] px-2 py-1 font-mono text-[12px] font-semibold text-[#1F6B2C] dark:bg-white/5 dark:text-[#7FD48E]">Code: {liveA.code?.value}</span>
                      </div>
                      <div className="grid grid-cols-3 divide-x divide-[#EEF2F6] dark:divide-[#28282C]">
                        {[[Users, `${liveA.joined} / ${liveA.expected || '—'}`, 'Students joined'], [Clock3, liveA.endsAt ? (new Date(liveA.endsAt).getTime() > now ? clock(new Date(liveA.endsAt).getTime() - now) : 'Time up') : `${liveA.durationMin} min`, liveA.status === 'PAUSED' ? 'Paused' : 'Time remaining'], [FileText, `${liveA.durationMin ?? '—'} min`, 'Duration']].map(([Icon, v, l]: any) => (
                          <div key={l} className="flex items-center gap-3 px-4 py-3"><Icon className="h-5 w-5 shrink-0 text-gog" strokeWidth={1.75} /><div className="min-w-0"><p className="text-[15px] font-semibold tabular-nums text-indigo-navy">{v}</p><p className="truncate text-[12px] text-ink-muted">{l}</p></div></div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-[#CBD5E1] px-4 py-4 dark:border-[#2F2F34]">
                      <p className="text-[13px] text-ink-muted">No examination is live right now.{d.upcoming[0] ? ` Next: ${d.upcoming[0].title}.` : ''}</p>
                      <Link href="/teacher/classrooms"><Button size="sm" variant="outline"><PlayCircle className="h-4 w-4" /> Start a class</Button></Link>
                    </div>
                  )}
                </div>
              </Card>

              {/* recent classes */}
              <Card>
                <CardHeader title="Recent Classes" icon={<Users className="h-5 w-5" />} actions={<Link href="/teacher/classrooms" className="flex items-center gap-1 text-[13px] font-medium text-indigo hover:underline">View all classes <ArrowRight className="h-3.5 w-3.5" /></Link>} />
                <div className="pb-2">
                  <Table compact rows={d.recentClasses} rowKey={(r: any) => String(r.id)} empty={<Empty title="No classes yet" action={<Link href="/teacher/classrooms"><Button size="sm">Create class</Button></Link>} />} cols={[
                    { key: 'name', label: 'Class', render: (r: any) => <span className="block"><span className="block font-medium text-ink">{r.name}</span>{r.subject && <span className="block text-[12px] text-ink-muted">{r.subject}</span>}</span> },
                    { key: 'students', label: 'Students', align: 'center' },
                    { key: 'last', label: 'Last assessment', render: (r: any) => r.lastAssessment ? <span className="block"><span className="block text-ink">{r.lastAssessment.title}</span><span className="block text-[12px] text-ink-muted">{fmtDate(r.lastAssessment.at)}</span></span> : <span className="text-ink-muted">—</span> },
                    { key: 'a', label: 'Action', align: 'center', render: (r: any) => <Link href={`/teacher/classrooms/${r.id}`}><Button size="sm" variant="outline" className="h-7 px-2.5">Open <ExternalLink className="h-3.5 w-3.5" /></Button></Link> },
                  ]} />
                </div>
              </Card>
            </div>

            <div className="min-w-0 space-y-4">
              <Card><CardHeader title="Needs Your Attention" icon={<AlertTriangle className="h-5 w-5" />} />
                <div className="space-y-2 px-5 pb-5 pt-2">
                  {attention.length === 0 && <p className="flex items-center gap-2 rounded-lg border border-[#C9E7CF] bg-[#EEF7F0] px-3 py-2.5 text-[13px] text-[#1F6B2C] dark:border-transparent dark:text-[#7FD48E]"><CheckCircle2 className="h-4 w-4" /> You are all caught up.</p>}
                  {attention.map((x) => (
                    <Link key={x.text} href={x.href} className={cx('flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-[13px] dark:border-transparent', x.tone === 'green' ? 'border-[#C9E7CF] bg-[#EEF7F0] text-[#1F6B2C]' : x.tone === 'amber' ? 'border-[#F2E3C4] bg-[#FDF6EA] text-[#92400E]' : 'border-[#F3D9DC] bg-[#FCF0F1] text-[#B91C1C]')}>
                      <span className="min-w-0">{x.text}</span><span className="flex shrink-0 items-center gap-1 font-medium">{x.cta} <ArrowRight className="h-3.5 w-3.5" /></span>
                    </Link>
                  ))}
                </div>
              </Card>
              <Card><CardHeader title="Recent Activity" icon={<Zap className="h-5 w-5" />} />
                {d.recentAlerts.length ? (
                  <ol className="relative mx-5 mb-3 mt-2 space-y-3.5 border-l border-[#E2E8F0] pl-4 dark:border-[#2F2F34]">
                    {d.recentAlerts.slice(0, 5).map((r: any) => (
                      <li key={r._id} className="relative">
                        <span className={cx('absolute -left-[21px] top-1.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#1C1C1F]', r.severity === 'CRITICAL' || r.severity === 'HIGH' ? 'bg-[#E02424]' : 'bg-[#D97706]')} />
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 text-[13px] font-medium text-ink">{r.type.replace(/_/g, ' ').toLowerCase().replace(/^./, (c: string) => c.toUpperCase())}</p>
                          <span className="shrink-0 text-[11px] text-ink-muted">{new Date(r.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p className="truncate text-[12px] text-ink-muted">{r.studentId?.name ?? 'Student'} · {r.assessmentId?.title ?? ''}</p>
                      </li>
                    ))}
                  </ol>
                ) : <Empty title="No recent activity" />}
                <div className="border-t border-[#EEF2F6] py-2.5 text-center dark:border-[#28282C]"><Link href="/teacher/live" className="inline-flex items-center gap-1 text-[13px] font-medium text-indigo hover:underline">View all activity <ArrowRight className="h-3.5 w-3.5" /></Link></div>
              </Card>
              <Card><CardHeader title="Quick Actions" icon={<Zap className="h-5 w-5" />} />
                <div className="grid grid-cols-2 gap-2.5 px-5 pb-5 pt-2">
                  {[[FilePlus2, 'Create Assessment', '/teacher/assessments/new?quick=1'], [PlayCircle, 'Start Class', '/teacher/classrooms'], [Download, 'Download Report', '/teacher/reports'], [Users, 'Manage Students', '/teacher/students']].map(([Icon, l, h]: any) => (
                    <Link key={l} href={h} className="flex flex-col items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-3 text-center text-[12.5px] font-medium text-indigo-navy transition hover:border-indigo/30 hover:bg-[#F1F2FB] dark:border-[#2F2F34] dark:bg-white/[.02]"><Icon className="h-5 w-5 text-indigo" strokeWidth={1.75} />{l}</Link>
                  ))}
                </div>
              </Card>
            </div>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <Card><CardHeader title="Student Performance Trend" subtitle="Average % per assessment" />
              <div className="p-4 pt-2"><LinesChart data={d.performanceTrend} x="title" lines={[{ key: 'averagePct', name: 'Average %' }]} unit="%" /></div></Card>
            <TodayTop />
          </div>
        </div>
      )}
    </>
  );
}

/** Today's Top Three across this teacher's classes (published results only). */
function TodayTop() {
  const { data } = useApi<any>('/leaderboard?period=daily');
  const { data: week } = useApi<any>('/leaderboard?period=weekly');
  const d = data?.ranking?.length ? data : week;
  return (
    <Card>
      <CardHeader title={data?.ranking?.length ? "Today's Top Three" : "This week's Top Three"} subtitle="From published marks only · flags never change rank" actions={<Link href="/teacher/leaderboard" className="text-[13px] text-indigo hover:underline">Full leaderboard</Link>} />
      <div className="p-4">{!d ? <LoadingBlock rows={2} /> : d.ranking.length ? <LeaderboardPodium podium={d.podium} valueKey="averagePercentage" /> : <Empty title="No published results yet" text="The podium appears automatically after results are published." />}</div>
    </Card>
  );
}
