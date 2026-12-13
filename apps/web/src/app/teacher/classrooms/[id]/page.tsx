'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Pencil, FileText, UserMinus, Plus } from 'lucide-react';
import { Button, Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Table, Tabs, Badge, Modal, Field, Input, Textarea, Stat, statusTone, useConfirm, useToast } from '@/components/ui';
import { ClassroomForm, StartEndClass } from '@/components/Classroom';
import { AddStudent, BulkUpload } from '@/components/StudentTools';
import { BarsChart } from '@/components/Charts';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';
import { fmtDateTime, pct, STATUS_LABEL } from '@/lib/format';

export default function ClassroomDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<any>(`/classrooms/${id}`);
  const { data: list, reload: reloadList } = useApi<any[]>('/classrooms');
  const [tab, setTab] = useState('students');
  const [edit, setEdit] = useState(false);
  const [fix, setFix] = useState<any>(null);
  const confirm = useConfirm();
  const toast = useToast();
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock rows={8} />;
  const c = data.classroom;
  const withSession = list?.find((x) => x._id === id) ?? c;
  const done = data.assessments.filter((a: any) => a.averagePct != null);
  return (
    <>
      <PageHeader title={c.name} subtitle={`${c.subject} · ${[c.branch, c.semester && `Sem ${c.semester}`, c.section && `Sec ${c.section}`, c.academicYear].filter(Boolean).join(' · ')}`} actions={<>
        <StartEndClass classroom={withSession} onChange={() => { reload(); reloadList(); }} />
        <Link href={`/teacher/assessments/new?classroomId=${id}`}><Button size="sm"><Plus className="h-4 w-4" /> New test</Button></Link>
        <Link href={`/teacher/reports?classroomId=${id}`}><Button size="sm" variant="outline"><FileText className="h-4 w-4" /> Reports</Button></Link>
        <Button size="sm" variant="ghost" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> Edit</Button>
      </>} />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Students" value={data.students.length} />
        <Stat label="Classes conducted" value={data.sessions.filter((s: any) => s.endedAt).length} tone="green" />
        <Stat label="Assessments" value={data.assessments.length} tone="blue" />
        <Stat label="Proctoring flags" value={data.flagSummary.reduce((t: number, f: any) => t + f.n, 0)} tone="red" />
      </div>
      <Card>
        <div className="px-4 pt-2"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'students', label: `Students (${data.students.length})` }, { value: 'sessions', label: 'Class sessions' }, { value: 'assessments', label: 'Assessments' }, { value: 'analytics', label: 'Analytics' }]} /></div>
        {tab === 'students' && (
          <>
            <div className="flex flex-wrap justify-end gap-2 p-4"><AddStudent classroomId={id} onDone={reload} /><BulkUpload classroomId={id} onDone={reload} /></div>
            <Table rows={data.students} testId="class-students" cols={[
              { key: 'rollNumber', label: 'Roll No.', render: (s: any) => s.student?.rollNumber },
              { key: 'name', label: 'Name', render: (s: any) => <Link href={`/teacher/students/${s._id}`} className="text-indigo hover:underline">{s.name}</Link> },
              { key: 'loginId', label: 'Login ID', render: (s: any) => <span className="font-mono text-xs">{s.loginId}</span> },
              { key: 'email', label: 'Email' },
              { key: 'active', label: 'Status', render: (s: any) => <Badge tone={s.active ? 'green' : 'gray'}>{s.active ? 'Active' : 'Inactive'}</Badge> },
              { key: 'x', label: '', render: (s: any) => <button title="Remove from classroom" aria-label="Remove from classroom" className="text-ink-muted hover:text-bad" onClick={async () => { if (await confirm({ title: 'Remove student from classroom?', message: `${s.name} will no longer see this classroom's assessments. Records are kept.`, danger: true })) { await api.del(`/classrooms/${id}/students/${s._id}`); toast('Removed'); reload(); } }}><UserMinus className="h-4 w-4" /></button> },
            ]} />
          </>
        )}
        {tab === 'sessions' && (
          <Table rows={data.sessions} cols={[
            { key: 'startedAt', label: 'Started', render: (s: any) => fmtDateTime(s.startedAt) },
            { key: 'endedAt', label: 'Ended', render: (s: any) => s.endedAt ? fmtDateTime(s.endedAt) : <Badge tone="green">In progress</Badge> },
            { key: 'durationMin', label: 'Duration', align: 'right', render: (s: any) => s.durationMin ? `${s.durationMin} min` : '—' },
            { key: 'topic', label: 'Topic' },
            { key: 'assessments', label: 'Assessments', align: 'right', render: (s: any) => (s.assessmentIds ?? []).length },
            { key: 'participantCount', label: 'Participation', align: 'right', render: (s: any) => s.participantCount ?? '—' },
            { key: 'remarks', label: 'Remarks' },
            { key: 'c', label: '', render: (s: any) => <Button size="sm" variant="ghost" onClick={() => setFix({ ...s, reason: '' })}>Correct</Button> },
          ]} />
        )}
        {tab === 'assessments' && (
          <Table rows={data.assessments} onRowClick={(a: any) => (location.href = a.status === 'ENDED' ? `/teacher/results/${a._id}` : `/teacher/assessments/${a._id}`)} cols={[
            { key: 'title', label: 'Assessment' }, { key: 'kind', label: 'Type' },
            { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> },
            { key: 'startedAt', label: 'Conducted', render: (a: any) => fmtDateTime(a.startedAt) },
            { key: 'submissions', label: 'Submissions', align: 'right' },
            { key: 'averagePct', label: 'Average', align: 'right', render: (a: any) => pct(a.averagePct) },
          ]} />
        )}
        {tab === 'analytics' && (
          <div className="grid gap-6 p-4 lg:grid-cols-2">
            <div><p className="mb-2 text-sm font-semibold">Average % per assessment</p><BarsChart data={done.map((a: any) => ({ name: a.title.slice(0, 16), avg: Math.round(a.averagePct * 10) / 10 }))} x="name" bars={[{ key: 'avg', name: 'Average %' }]} unit="%" /></div>
            <div><p className="mb-2 text-sm font-semibold">Proctoring flags by type</p><BarsChart data={data.flagSummary.map((f: any) => ({ type: f._id.replace(/_/g, ' '), n: f.n }))} x="type" bars={[{ key: 'n', name: 'Flags', color: '#DC2626' }]} /></div>
          </div>
        )}
      </Card>
      <Modal open={edit} onClose={() => setEdit(false)} title="Edit classroom" size="lg"><ClassroomForm initial={c} onSaved={() => { setEdit(false); reload(); }} onCancel={() => setEdit(false)} /></Modal>
      <Modal open={!!fix} onClose={() => setFix(null)} title="Correct class record" footer={<Button disabled={!fix?.reason || fix.reason.length < 3} onClick={async () => { try { await api.patch(`/classrooms/sessions/${fix._id}`, { topic: fix.topic, remarks: fix.remarks, reason: fix.reason }); toast('Record corrected (audit history kept)'); setFix(null); reload(); } catch (e: any) { toast(e.message, 'error'); } }}>Save correction</Button>}>
        {fix && <div className="space-y-3">
          <Field label="Topic"><Input value={fix.topic ?? ''} onChange={(e) => setFix({ ...fix, topic: e.target.value })} /></Field>
          <Field label="Remarks"><Textarea value={fix.remarks ?? ''} onChange={(e) => setFix({ ...fix, remarks: e.target.value })} /></Field>
          <Field label="Reason for correction" required><Input value={fix.reason} onChange={(e) => setFix({ ...fix, reason: e.target.value })} /></Field>
          {fix.corrections?.length > 0 && <div className="text-xs text-ink-muted">{fix.corrections.map((c: any, i: number) => <p key={i}>{fmtDateTime(c.at)} — {c.field}: “{String(c.from ?? '')}” → “{String(c.to ?? '')}” ({c.reason})</p>)}</div>}
        </div>}
      </Modal>
    </>
  );
}
