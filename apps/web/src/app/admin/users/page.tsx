'use client';
import { useState } from 'react';
import { Plus, Search, Copy } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Input, Select, Pager, Modal, Field, useToast, useConfirm } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/auth';
import { api, qs } from '@/lib/api';
import { ROLE_LABEL, fmtDateTime } from '@/lib/format';

export default function Users() {
  const { me } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [f, setF] = useState({ q: '', role: '', status: '', institutionId: '' });
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<any>(`/admin/users${qs({ ...f, page, limit: 25 })}`);
  const { data: depts } = useApi<any[]>('/admin/departments');
  const [form, setForm] = useState<any>(null);
  const [cred, setCred] = useState<any>(null);
  const roles = me?.role === 'HEAD_ADMIN' ? ['HEAD_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT'] : ['TEACHER', 'STUDENT'];
  const save = async () => {
    try {
      const body = { ...form, student: form.role === 'STUDENT' ? { rollNumber: form.rollNumber, branch: form.branch, semester: form.semester || undefined, section: form.section } : undefined };
      if (form._id) { await api.patch(`/admin/users/${form._id}`, body); toast('User updated'); }
      else { const r = await api.post('/admin/users', body); setCred({ loginId: r.user.loginId, pw: r.temporaryPassword }); }
      setForm(null); reload();
    } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <>
      <PageHeader title="User Management" subtitle="Teachers and admins are created here; students can also be added by teachers." actions={<Button onClick={() => setForm({ role: 'TEACHER', name: '', loginId: '', email: '' })} data-testid="new-user"><Plus className="h-4 w-4" /> New user</Button>} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-ink-line p-4">
          <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-9" placeholder="Search" value={f.q} onChange={(e) => { setF({ ...f, q: e.target.value }); setPage(1); }} /></div>
          <Select className="w-44" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="">All roles</option>{['HEAD_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT'].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>
          <Select className="w-40" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="pending">Pending approval</option></Select>
        </div>
        {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : (
          <>
            <Table rows={data.items} testId="users-table" cols={[
              { key: 'name', label: 'Name', render: (u: any) => <span className="block"><span className="block font-medium">{u.name}{u.isDemo && <Badge tone="amber" className="ml-1">demo</Badge>}</span><span className="block font-mono text-[12px] text-ink-muted">{u.loginId}</span></span> },
              { key: 'role', label: 'Role', render: (u: any) => <Badge tone="indigo">{ROLE_LABEL[u.role]}</Badge> },
              { key: 'd', label: 'Department', render: (u: any) => u.departmentId?.code ?? '—' },
              { key: 'lastLoginAt', label: 'Last login', render: (u: any) => fmtDateTime(u.lastLoginAt) },
              { key: 'active', label: 'Status', render: (u: any) => !u.approved ? <Badge tone="amber">Pending</Badge> : <Badge tone={u.active ? 'green' : 'gray'}>{u.active ? 'Active' : 'Inactive'}</Badge> },
              { key: 'a', label: '', render: (u: any) => roles.includes(u.role) && u._id !== me?.id ? <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setForm({ ...u, departmentId: u.departmentId?._id ?? '', rollNumber: u.student?.rollNumber, branch: u.student?.branch, semester: u.student?.semester, section: u.student?.section })}>Edit</Button>
                {!u.approved && <Button size="sm" variant="ghost" onClick={async () => { await api.post(`/admin/users/${u._id}/approve`); reload(); }}>Approve</Button>}
                <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: 'Reset password?' })) { const r = await api.post(`/admin/users/${u._id}/reset-password`); setCred({ loginId: u.loginId, pw: r.temporaryPassword }); } }}>Reset password</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: u.active ? `Deactivate ${u.name}?` : `Activate ${u.name}?`, danger: u.active })) { await api.post(`/admin/users/${u._id}/status`, { active: !u.active }); toast('Updated'); reload(); } }}>{u.active ? 'Deactivate' : 'Activate'}</Button>
                <Button size="sm" variant="ghost" className="text-bad" onClick={async () => { if (await confirm({ title: `Delete ${u.name}?`, message: 'Only possible when the user has no academic records.', danger: true })) { try { await api.del(`/admin/users/${u._id}`); toast('Deleted'); reload(); } catch (e: any) { toast(e.message, 'error'); } } }}>Delete</Button>
              </div> : null },
            ]} />
            <Pager page={page} total={data.total} limit={25} onPage={setPage} />
          </>
        )}
      </Card>
      <Modal open={!!form} onClose={() => setForm(null)} title={form?._id ? 'Edit user' : 'New user'} size="lg" footer={<><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save} data-testid="user-save">Save</Button></>}>
        {form && <div className="grid grid-cols-2 gap-3">
          <Field label="Role" required><Select value={form.role} disabled={!!form._id} onChange={(e) => setForm({ ...form, role: e.target.value })} data-testid="user-role">{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
          <Field label="Full name" required className="col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="user-name" /></Field>
          <Field label="Login ID" required><Input value={form.loginId} onChange={(e) => setForm({ ...form, loginId: e.target.value })} data-testid="user-login" /></Field>
          <Field label="Email"><Input type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Department"><Select value={form.departmentId ?? ''} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}><option value="">—</option>{depts?.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</Select></Field>
          {!form._id && <Field label="First password" hint="Leave empty to generate one. The user must change it at first sign-in." className="col-span-2"><Input type="text" autoComplete="new-password" placeholder="Optional — at least 8 characters with a letter and a number" value={form.password ?? ''} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="user-password" /></Field>}
          {form.role !== 'STUDENT' ? <Field label="Designation"><Input value={form.designation ?? ''} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></Field> : <>
            <Field label="Roll number"><Input value={form.rollNumber ?? ''} onChange={(e) => setForm({ ...form, rollNumber: e.target.value })} /></Field>
            <Field label="Branch"><Input value={form.branch ?? ''} onChange={(e) => setForm({ ...form, branch: e.target.value })} /></Field>
            <Field label="Semester"><Input value={form.semester ?? ''} onChange={(e) => setForm({ ...form, semester: e.target.value })} /></Field>
            <Field label="Section"><Input value={form.section ?? ''} onChange={(e) => setForm({ ...form, section: e.target.value })} /></Field></>}
        </div>}
      </Modal>
      <Modal open={!!cred} onClose={() => undefined} title="Account ready — note these sign-in details" size="sm" footer={<><Button variant="outline" onClick={() => { navigator.clipboard?.writeText(`Login ID: ${cred?.loginId}\nPassword: ${cred?.pw}`).then(() => toast('Copied')).catch(() => toast('Copy not available — please note it down', 'error')); }}><Copy className="h-4 w-4" /> Copy</Button><Button onClick={() => setCred(null)} data-testid="cred-done">I have noted it</Button></>}>
        <p className="text-[13px] text-ink-muted">Share these with the user privately. For security the password is <b>shown only once</b>; the user must set a new password at first sign-in. Lost it? Use <b>Reset password</b> to get a new one.</p>
        <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[14px]" data-testid="temp-cred">Login ID: {cred?.loginId}<br />Password: <b>{cred?.pw}</b></div>
      </Modal>
    </>
  );
}