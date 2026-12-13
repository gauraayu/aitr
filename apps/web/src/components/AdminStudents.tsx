'use client';
import { useEffect, useState } from 'react';
import { KeyRound, UserX, UserCheck, Pencil, History, Trash2, FileText, Copy, ShieldCheck } from 'lucide-react';
import { Button, Field, Input, Modal, Select, Badge, Table, LoadingBlock, useToast, useConfirm } from '@/components/ui';
import { api, download } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';

export const fmtD = (d?: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export function statusBadge(u: any) {
  if (u.removedRegistration?.at) return <Badge tone="gray">Removed</Badge>;
  if (!u.approved) return <Badge tone="amber">Pending approval</Badge>;
  return u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>;
}

/** All admin actions on one student account. Every action is audited on the server. */
export function StudentActions({ u, onChange }: { u: any; onChange: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<null | 'edit' | 'remove' | 'activity' | 'password'>(null);
  const [temp, setTemp] = useState<string | null>(null);
  const run = async (fn: () => Promise<any>, msg: string) => { try { await fn(); toast(msg); onChange(); } catch (e: any) { toast(e.message, 'error'); } };
  const removed = !!u.removedRegistration?.at;
  return (
    <div className="grid grid-cols-[repeat(3,max-content)] gap-x-0.5 gap-y-0.5">
      <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title="View profile and activity" onClick={() => setDialog('activity')} data-testid={`view-${u.student?.enrollmentNumber ?? u._id}`}><History className="h-4 w-4 shrink-0" /> Activity</Button>
      {!removed && <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title="Edit academic details" onClick={() => setDialog('edit')}><Pencil className="h-4 w-4 shrink-0" /> Edit</Button>}
      {!removed && <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title="Reset password" aria-label="Reset password" data-testid={`reset-${u.student?.enrollmentNumber ?? u._id}`} onClick={async () => {
        const c = await confirm({ title: `Reset password for ${u.name}?`, message: 'Verify the student identity (college ID / enrollment record) first. A temporary password is generated, all existing sessions are signed out, and the student must set a new password at next login. Existing passwords are never visible to anyone.', confirmText: 'Generate temporary password' });
        if (!c) return;
        try { const r = await api.post(`/admin/users/${u._id}/reset-password`); setTemp(r.temporaryPassword); setDialog('password'); onChange(); } catch (e: any) { toast(e.message, 'error'); }
      }}><KeyRound className="h-4 w-4 shrink-0" /> Password</Button>}
      {!removed && !u.approved && <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title="Approve registration" onClick={() => run(() => api.post(`/admin/users/${u._id}/approve`), 'Approved — student mapped into matching classes')}><UserCheck className="h-4 w-4 shrink-0 text-gog" /> Approve</Button>}
      {!removed && u.approved && <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title={u.active ? 'Deactivate account' : 'Activate account'} onClick={() => run(() => api.post(`/admin/users/${u._id}/status`, { active: !u.active }), u.active ? 'Account deactivated — signed out everywhere' : 'Account activated')}>{u.active ? <><UserX className="h-4 w-4 shrink-0 text-bad" /> Deactivate</> : <><UserCheck className="h-4 w-4 shrink-0 text-gog" /> Activate</>}</Button>}
      {!removed && <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title="Download student report" onClick={() => download(`/reports/generate?kind=CONSOLIDATED_STUDENT&studentId=${u._id}&period=monthly&format=pdf`, 'student-report.pdf').catch((e) => toast(e.message, 'error'))}><FileText className="h-4 w-4 shrink-0" /> Report</Button>}
      {!removed && <Button size="sm" variant="ghost" className="h-7 justify-start gap-1.5 px-2 text-[12px] font-medium" title="Delete incorrect registration" onClick={() => setDialog('remove')} data-testid={`remove-${u.student?.enrollmentNumber ?? u._id}`}><Trash2 className="h-4 w-4 shrink-0 text-bad" /> Delete</Button>}

      {dialog === 'edit' && <EditAcademic u={u} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); onChange(); }} />}
      {dialog === 'remove' && <RemoveRegistration u={u} onClose={() => setDialog(null)} onDone={() => { setDialog(null); onChange(); }} />}
      {dialog === 'activity' && <Activity id={u._id} onClose={() => setDialog(null)} />}
      <Modal open={dialog === 'password'} onClose={() => { setDialog(null); setTemp(null); }} title="Temporary password generated" size="sm">
        <p className="text-sm text-ink-muted">Share this securely with the verified student only. It works once; they must create a new permanent password when they log in. All their previous sessions have been signed out.</p>
        <div className="mt-3 flex items-center justify-between rounded-lg bg-ink-bg px-3 py-2 font-mono text-lg font-bold" data-testid="temp-password">{temp}<button onClick={() => navigator.clipboard?.writeText(temp ?? '')} aria-label="Copy"><Copy className="h-4 w-4" /></button></div>
      </Modal>
    </div>
  );
}

function EditAcademic({ u, onClose, onSaved }: { u: any; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<any>({ name: u.name, email: u.email ?? '', enrollmentNumber: u.student?.enrollmentNumber ?? '', rollNumber: u.student?.rollNumber ?? '', course: u.student?.course ?? '', branch: u.student?.branch ?? '', academicYear: u.student?.academicYear ?? '', semester: u.student?.semester ?? '', section: u.student?.section ?? '' });
  const save = async () => {
    try { await api.patch(`/students/${u._id}`, { ...f, semester: f.semester ? Number(f.semester) : undefined }); toast('Academic details updated — class mapping refreshed'); onSaved(); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <Modal open onClose={onClose} title={`Edit academic details — ${u.name}`} footer={<Button onClick={save}>Save changes</Button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {[['name', 'Full name'], ['email', 'Email'], ['enrollmentNumber', 'Enrollment number'], ['rollNumber', 'Roll number'], ['course', 'Course'], ['branch', 'Branch'], ['academicYear', 'Academic year'], ['semester', 'Semester'], ['section', 'Section']].map(([k, l]) => (
          <Field key={k} label={l}><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} type={k === 'semester' ? 'number' : 'text'} /></Field>
        ))}
      </div>
    </Modal>
  );
}

/** Spec: confirmation modal with name, enrollment, registration date, assessment count, mandatory reason and checkbox. */
export function RemoveRegistration({ u, onClose, onDone }: { u: any; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/admin/students/${u._id}/remove-registration`, { reason, confirm: true });
      toast(`Registration removed. Enrollment ${r.enrollmentReleased ?? ''} released; ${r.attemptsPreserved} attempt(s) preserved for investigation.`);
      onDone();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Delete incorrect registration" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={!ok || reason.trim().length < 10} loading={busy} onClick={submit} data-testid="remove-confirm">Remove registration</Button></>}>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {[['Student name', u.name], ['Enrollment number', u.student?.enrollmentNumber ?? '—'], ['Registration date', fmtD(u.createdAt)], ['Assessment count', u.attempts ?? 0]].map(([k, v]) => <div key={k as string} className="rounded-lg bg-ink-bg p-2.5"><dt className="text-[11px] text-ink-muted">{k}</dt><dd className="font-semibold">{v as any}</dd></div>)}
      </dl>
      <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">The account is deactivated and signed out everywhere, and its enrollment number, roll number, login ID and email are released for a fresh registration. Its examination records stay attached to this removed account for investigation — they are <b>never</b> moved to another student.</p>
      <Field label="Reason for removal (required)" className="mt-3"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Registered with another student's enrollment number — verified with college ID" data-testid="remove-reason" /></Field>
      <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={ok} onChange={(e) => setOk(e.target.checked)} data-testid="remove-check" /> I have verified the student&apos;s identity and confirm that this registration should be removed.</label>
    </Modal>
  );
}

function Activity({ id, onClose }: { id: string; onClose: () => void }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get(`/admin/students/${id}/activity`).then(setD).catch(() => setD({ error: true })); }, [id]);
  return (
    <Modal open onClose={onClose} title="Student profile, examination history and account activity" size="lg">
      {!d ? <LoadingBlock /> : d.error ? <p className="text-sm text-bad">Could not load.</p> : (
        <div className="space-y-4">
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            {[['Name', d.student.name], ['Enrollment No.', d.student.student?.enrollmentNumber], ['Roll No.', d.student.student?.rollNumber], ['Email', d.student.email], ['Course / Branch', [d.student.student?.course, d.student.student?.branch].filter(Boolean).join(' / ')], ['Year / Sem / Sec', [d.student.student?.academicYear, d.student.student?.semester, d.student.student?.section].filter(Boolean).join(' / ')], ['Registered', fmtD(d.student.createdAt)], ['Last login', d.student.lastLoginAt ? fmtDateTime(d.student.lastLoginAt) : '—'], ['Status', d.student.active ? 'Active' : 'Inactive']].map(([k, v]) => <div key={k as string} className="rounded-lg bg-ink-bg p-2"><p className="text-[11px] text-ink-muted">{k}</p><p className="font-medium">{(v as any) || '—'}</p></div>)}
          </div>
          <div><p className="mb-1 text-sm font-semibold">Examination history</p>
            <Table compact rows={d.attempts} rowKey={(r: any) => r._id} cols={[{ key: 'a', label: 'Assessment', render: (r: any) => r.assessmentId?.title }, { key: 's', label: 'Subject', render: (r: any) => r.assessmentId?.subject ?? '' }, { key: 'status', label: 'Status' }, { key: 'score', label: 'Score', render: (r: any) => (r.score != null ? `${r.score}/${r.maxScore}` : '—') }, { key: 'f', label: 'Flags', render: (r: any) => r.counters?.flags ?? 0 }, { key: 'd', label: 'Date', render: (r: any) => fmtD(r.submittedAt ?? r.createdAt) }]} />
          </div>
          <div><p className="mb-1 text-sm font-semibold">Account activity (audit log)</p>
            <ul className="max-h-56 divide-y divide-ink-line overflow-y-auto text-xs">{d.logs.map((l: any) => <li key={l._id} className="flex justify-between gap-3 py-1.5"><span><ShieldCheck className="mr-1 inline h-3 w-3 text-ink-muted" />{l.action.replace(/_/g, ' ').toLowerCase()}{l.reason ? ` — ${l.reason}` : ''}</span><span className="shrink-0 text-ink-muted">{fmtDateTime(l.createdAt)}</span></li>)}</ul>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Compact columns: related details share one cell so the table fits a laptop screen without sideways scrolling. */
export const STUDENT_COLUMNS = (onChange: () => void) => [
  { key: 'name', label: 'Student', render: (u: any) => <span className="block min-w-[140px]"><span className="block font-medium text-ink">{u.name}</span><span className="block text-[12px] text-ink-muted">{u.email ?? '—'}</span></span> },
  { key: 'en', label: 'Enrollment / Roll', render: (u: any) => <span className="block font-mono text-[12px]"><span className="block text-ink">{u.student?.enrollmentNumber ?? '—'}</span><span className="block text-ink-muted">{u.student?.rollNumber ?? '—'}</span></span> },
  { key: 'course', label: 'Programme', render: (u: any) => <span className="block text-[12px]"><span className="block text-ink">{[u.student?.course, u.student?.branch].filter(Boolean).join(' · ') || '—'}</span><span className="block text-ink-muted">{[u.student?.academicYear, u.student?.semester && `Sem ${u.student.semester}`, u.student?.section && `Sec ${u.student.section}`].filter(Boolean).join(' · ')}</span></span> },
  { key: 'reg', label: 'Registered / Last login', render: (u: any) => <span className="block text-[12px]"><span className="block text-ink">{fmtD(u.createdAt)}</span><span className="block text-ink-muted">{u.lastLoginAt ? fmtD(u.lastLoginAt) : 'Never signed in'}</span></span> },
  { key: 'status', label: 'Status', render: (u: any) => statusBadge(u) },
  { key: 'attempts', label: 'Tests', align: 'right' as const, render: (u: any) => u.attempts ?? 0 },
  { key: 'actions', label: '', render: (u: any) => <StudentActions u={u} onChange={onChange} /> },
];