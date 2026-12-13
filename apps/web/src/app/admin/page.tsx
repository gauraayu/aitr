'use client';
import Link from 'next/link';
import { Building2, Layers, GraduationCap, Users, School, ClipboardList, Radar, CheckCircle2, UserCheck, Activity } from 'lucide-react';
import { Button, Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Stat, Table, Badge } from '@/components/ui';
import { BarsChart } from '@/components/Charts';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, pct } from '@/lib/format';

export default function AdminHome() {
  const { me } = useAuth();
  const { data: d, error, loading, reload } = useApi<any>('/admin/overview');
  const { data: health } = useApi<any>('/admin/health');
  const { data: ts } = useApi<any[]>('/admin/teacher-stats');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !d) return <LoadingBlock rows={8} />;
  const ok = (x: any) => <Badge tone={x?.ok ? 'green' : 'red'}>{x?.ok ? 'OK' : 'Unavailable'}</Badge>;
  const services: [string, any][] = health ? [['Application', health.application], ['Database', health.database], ['Real-time updates', health.realtime], ['Background jobs', { ok: true }], ['Code runner', health.compiler], ['Camera / video', health.media]] : [];
  const down = services.filter(([, v]) => !v?.ok);
  return (
    <>
      <PageHeader hero title={`Welcome, ${me?.name}`} subtitle={me?.role === 'HEAD_ADMIN' ? 'Head Admin · Acropolis Institute of Technology and Research' : `Administrator · ${me?.institution?.name ?? 'AITR'}`}
        actions={<><Link href="/admin/students"><Button><GraduationCap className="h-4 w-4" /> Students</Button></Link><Link href="/admin/reports"><Button variant="outline">Reports</Button></Link></>}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Teachers" value={d.teachers} icon={<GraduationCap />} tone="blue" hint={`${d.departments} departments`} href="/admin/users" />
        <Stat label="Students" value={d.students} icon={<Users />} tone="indigo" hint={`${d.classrooms} classes`} href="/admin/students" />
        <Stat label="Live examinations" value={d.running} icon={<Radar />} tone="green" hint={`${d.exams} total · ${d.completed} completed`} href="/admin/live" />
        <Stat label="Pending approvals" value={d.pendingApprovals} icon={<UserCheck />} tone="amber" hint="New student registrations" href="/admin/students" />
      </div>
      <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card><CardHeader title="Classes conducted per teacher" subtitle="Last 30 days · Classes = lectures started with Start Class · Assessments = tests conducted" /><div className="p-4 pt-2"><BarsChart data={(ts ?? []).map((t) => ({ n: t.name.replace(/^(Prof|Dr|Mr|Ms|Mrs)\.?\s+/i, '').replace(/\s*\(demo\)$/i, ''), classes: t.classesConducted, tests: t.assessmentsConducted }))} x="n" bars={[{ key: 'classes', name: 'Classes' }, { key: 'tests', name: 'Assessments', color: '#479C55' }]} /></div></Card>
          <Card><CardHeader title="Teacher statistics" subtitle="Last 30 days" />
            <Table compact rows={ts ?? []} rowKey={(r: any) => r.teacherId} cols={[
              { key: 'name', label: 'Teacher', render: (r: any) => <span><span className="block font-medium">{r.name}</span><span className="text-[12px] text-ink-muted">{r.department ?? '—'}</span></span> },
              { key: 'classesConducted', label: 'Classes', align: 'right' }, { key: 'assessmentsConducted', label: 'Tests', align: 'right' },
              { key: 'submissions', label: 'Submissions', align: 'right' }, { key: 'averageMarksPct', label: 'Avg marks', align: 'right', render: (r: any) => pct(r.averageMarksPct) }, { key: 'flags', label: 'Flags', align: 'right' }]} /></Card>
        </div>
        <div className="min-w-0 space-y-5">
          <Card><CardHeader title="System health" actions={<Link href="/admin/settings" className="text-[13px] text-indigo hover:underline">Details</Link>} />
            {health ? <ul className="px-5 pb-4 text-[13px]">{services.map(([k, v]) => <li key={k} className="flex items-center justify-between border-b border-[#EEF2F6] py-2 last:border-0 dark:border-[#28282C]"><span className="text-ink">{k}</span>{ok(v)}</li>)}</ul> : <LoadingBlock />}
          </Card>
          <Card><CardHeader title="Recent activity" actions={<Link href="/admin/audit" className="text-[13px] text-indigo hover:underline">Audit log</Link>} />
            {d.recentActivity.length ? (
              <ol className="relative mx-5 mb-4 mt-1 space-y-3 border-l border-[#E2E8F0] pl-4 dark:border-[#2F2F34]">
                {d.recentActivity.slice(0, 7).map((r: any) => (
                  <li key={r._id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-indigo ring-2 ring-white dark:ring-[#1C1C1F]" />
                    <p className="text-[13px] text-ink">{r.action.replace(/_/g, ' ').toLowerCase().replace(/^./, (c: string) => c.toUpperCase())}</p>
                    <p className="truncate text-[12px] text-ink-muted">{r.actorId?.name ?? 'System'} · {fmtDateTime(r.createdAt)}</p>
                  </li>
                ))}
              </ol>
            ) : <p className="px-5 pb-5 text-[13px] text-ink-muted">No activity yet.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}