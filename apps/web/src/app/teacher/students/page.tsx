'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Input, Select, Pager, Button, Modal, useToast, useConfirm } from '@/components/ui';
import { AddStudent, BulkUpload, CredentialsList } from '@/components/StudentTools';
import { useApi } from '@/lib/useApi';
import { api, qs } from '@/lib/api';

export default function Students() {
  const [q, setQ] = useState('');
  const [classroomId, setCls] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creds, setCreds] = useState<any>(null);
  const toast = useToast();
  const confirm = useConfirm();
  const { data: classes } = useApi<any[]>('/classrooms');
  const { data, error, loading, reload } = useApi<any>(`/students${qs({ q, classroomId, status, page, limit: 25 })}`);
  return (
    <>
      <PageHeader title="Students" subtitle="Add, upload, search and manage student accounts." actions={<><AddStudent classroomId={classroomId || undefined} onDone={reload} /><BulkUpload classroomId={classroomId || undefined} onDone={reload} /></>} />
      <PendingApprovals onDone={reload} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-ink-line p-4">
          <div className="relative min-w-[240px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-9" placeholder="Search name, roll no., email, login ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
          <Select className="w-64" value={classroomId} onChange={(e) => { setCls(e.target.value); setPage(1); }}><option value="">All my classrooms</option>{classes?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>
          <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option></Select>
        </div>
        {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : (
          <>
            <Table rows={data.items} cols={[
              { key: 'roll', label: 'Roll No.', render: (s: any) => s.student?.rollNumber },
              { key: 'name', label: 'Name', render: (s: any) => <Link className="text-indigo hover:underline" href={`/teacher/students/${s._id}`}>{s.name}</Link> },
              { key: 'loginId', label: 'Login ID', render: (s: any) => <span className="font-mono text-xs">{s.loginId}</span> },
              { key: 'cls', label: 'Classrooms', render: (s: any) => s.classrooms.map((c: any) => c.name).join(', ') || '—' },
              { key: 'bs', label: 'Branch / Sem / Sec', render: (s: any) => [s.student?.branch, s.student?.semester, s.student?.section].filter(Boolean).join(' / ') || '—' },
              { key: 'active', label: 'Status', render: (s: any) => <Badge tone={s.active ? 'green' : 'gray'}>{s.active ? 'Active' : 'Inactive'}</Badge> },
              { key: 'a', label: 'Actions', render: (s: any) => <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: 'Reset password?', message: `A new temporary password will be generated for ${s.name}.` })) { const r = await api.post(`/students/${s._id}/reset-password`); setCreds([{ name: s.name, rollNumber: s.student?.rollNumber, loginId: r.loginId, temporaryPassword: r.temporaryPassword }]); } }}>Reset password</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: s.active ? 'Deactivate account?' : 'Activate account?', danger: s.active })) { await api.post(`/students/${s._id}/status`, { active: !s.active }); toast('Updated'); reload(); } }}>{s.active ? 'Deactivate' : 'Activate'}</Button>
              </div> },
            ]} />
            <Pager page={page} total={data.total} limit={25} onPage={setPage} />
          </>
        )}
      </Card>
      <Modal open={!!creds} onClose={() => setCreds(null)} title="New temporary password" size="lg">{creds && <CredentialsList items={creds} />}</Modal>
    </>
  );
}

/** Self-registrations waiting for approval that match one of this teacher's classes (branch + semester + section). */
function PendingApprovals({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const { data, reload } = useApi<any[]>('/students/pending');
  if (!data?.length) return null;
  return (
    <Card className="mb-4 border-amber-200">
      <div className="border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900">Registrations waiting for approval ({data.length})</div>
      <Table compact rows={data} rowKey={(u: any) => u._id} testId="pending-table" cols={[
        { key: 'name', label: 'Name' },
        { key: 'en', label: 'Enrollment No.', render: (u: any) => <span className="font-mono text-xs">{u.student?.enrollmentNumber}</span> },
        { key: 'roll', label: 'Roll No.', render: (u: any) => <span className="font-mono text-xs">{u.student?.rollNumber}</span> },
        { key: 'cls', label: 'Course / Branch / Sem / Sec', render: (u: any) => [u.student?.course, u.student?.branch, u.student?.semester && `Sem ${u.student.semester}`, u.student?.section].filter(Boolean).join(' · ') },
        { key: 'email', label: 'Email' },
        { key: 'a', label: '', render: (u: any) => <Button size="sm" onClick={async () => { try { const r = await api.post(`/students/${u._id}/approve`); toast(`Approved — added to ${r.groups} class(es)`); reload(); onDone(); } catch (e: any) { toast(e.message, 'error'); } }} data-testid={`approve-${u.student?.enrollmentNumber}`}>Approve</Button> },
      ]} />
    </Card>
  );
}
