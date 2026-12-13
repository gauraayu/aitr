'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Plus, Users, Search, FilePlus2, ListChecks, BarChart3, Trophy, Download, CalendarDays, UserCheck, Award, MapPin } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Empty, Modal, Badge, Input, Select, useToast } from '@/components/ui';
import { ClassroomForm, StartEndClass } from '@/components/Classroom';
import { useApi } from '@/lib/useApi';
import { download } from '@/lib/api';
import { fmtTime } from '@/lib/format';
import { useAuth } from '@/lib/auth';

/** My Classes — saved academic groups. Pick one and create a new assessment; details are filled in automatically. */
export default function Classrooms() {
  const { me } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/classrooms');
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sem, setSem] = useState('');
  const list = useMemo(() => (data ?? []).filter((c) => (!q || `${c.name} ${c.subject} ${c.branch} ${c.section}`.toLowerCase().includes(q.toLowerCase())) && (!sem || String(c.semester) === sem)), [data, q, sem]);
  return (
    <>
      <PageHeader title="My Classes" subtitle="Saved academic groups — reuse them for every new assessment. Students are mapped automatically from their registration." actions={<Button onClick={() => setOpen(true)} data-testid="new-classroom"><Plus className="h-4 w-4" /> Create new class</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted" /><Input className="w-72 pl-8" placeholder="Search class, subject, branch, section" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search classes" /></div>
        <div className="w-44"><Select value={sem} onChange={(e) => setSem(e.target.value)} aria-label="Filter by semester"><option value="">All semesters</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}</Select></div>
      </div>
      {error ? <ErrorBox error={error} onRetry={reload} /> : loading ? <LoadingBlock /> : !list.length ? (
        <Card><Empty title={data?.length ? 'No class matches your search' : 'No saved classes yet'} text="Create a class once (course, branch, year, semester, section, subject). It is saved and reused for every future test." action={<Button onClick={() => setOpen(true)}>Create new class</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" data-testid="group-cards">
          {list.map((c) => (
            <Card key={c._id} className="flex flex-col overflow-hidden" data-testid="group-card">
              <div className="border-b border-[#EEF0F7] bg-gradient-to-r from-indigo-soft/70 to-white px-5 py-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/teacher/classrooms/${c._id}`} className="block truncate text-[15px] font-bold text-indigo-navy hover:text-indigo">{c.name}</Link>
                    <p className="text-sm font-medium text-[#0E7490]">{c.subject}</p>
                  </div>
                  {c.activeSession && <Badge tone="green">Class in progress · {fmtTime(c.activeSession.startedAt)}</Badge>}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {[c.course, c.branch, c.academicYear, c.semester && `Sem ${c.semester}`, c.section && `Sec ${c.section}`, c.academicSession].filter(Boolean).map((x: string) => <Badge key={x}>{x}</Badge>)}
                  {c.room && <Badge tone="blue"><MapPin className="h-3 w-3" />{c.room}</Badge>}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 px-5 py-4 text-center">
                <Mini icon={<Users />} label="Eligible" value={c.studentCount} />
                <Mini icon={<UserCheck />} label="Participated" value={c.participated ?? 0} />
                <Mini icon={<ListChecks />} label="Assessments" value={c.assessmentsConducted ?? 0} />
                <Mini icon={<BarChart3 />} label="Average" value={c.averagePct != null ? `${c.averagePct}%` : '—'} />
                <Mini icon={<CalendarDays />} label="Last test" value={c.lastAssessmentAt ? new Date(c.lastAssessmentAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—'} />
                <Mini icon={<Award />} label="Top performer" value={c.recentTopPerformer ?? '—'} small />
              </div>
              <div className="mt-auto space-y-2 border-t border-[#EEF0F7] px-5 py-3">
                <Link href={`/teacher/assessments/new?classroomId=${c._id}`} className="block"><Button className="w-full" data-testid="group-new-assessment"><FilePlus2 className="h-4 w-4" /> Create new assessment</Button></Link>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <Link href={`/teacher/classrooms/${c._id}`}><Button size="sm" variant="outline" className="w-full"><Users className="h-3.5 w-3.5" /> View students</Button></Link>
                  <Link href={`/teacher/classrooms/${c._id}?tab=assessments`}><Button size="sm" variant="outline" className="w-full"><ListChecks className="h-3.5 w-3.5" /> Previous assessments</Button></Link>
                  <Link href={`/teacher/analytics?classroomId=${c._id}`}><Button size="sm" variant="outline" className="w-full"><BarChart3 className="h-3.5 w-3.5" /> View performance</Button></Link>
                  <Link href={`/teacher/leaderboard?classroomId=${c._id}`}><Button size="sm" variant="outline" className="w-full"><Trophy className="h-3.5 w-3.5" /> View leaderboard</Button></Link>
                  <Button size="sm" variant="outline" className="col-span-2" onClick={() => download(`/reports/generate?kind=CLASSROOM&classroomId=${c._id}&period=monthly&format=pdf`, 'monthly-class-report.pdf').catch((e) => toast(e.message, 'error'))}><Download className="h-3.5 w-3.5" /> Download monthly report</Button>
                </div>
                {String(c.teacherId?._id ?? c.teacherId) === me?.id && <div className="flex justify-end"><StartEndClass classroom={c} onChange={reload} /></div>}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Create new class" size="lg"><ClassroomForm onSaved={() => { setOpen(false); reload(); }} onCancel={() => setOpen(false)} /></Modal>
    </>
  );
}

function Mini({ icon, label, value, small }: { icon: React.ReactNode; label: string; value: React.ReactNode; small?: boolean }) {
  return (
    <div className="rounded-lg bg-[#F8FAFC] px-2 py-2">
      <p className="flex items-center justify-center gap-1 text-[10px] font-medium text-ink-muted [&_svg]:h-3 [&_svg]:w-3">{icon}{label}</p>
      <p className={`truncate font-bold text-indigo-navy ${small ? 'text-xs' : 'text-base'}`} title={String(value)}>{value}</p>
    </div>
  );
}
