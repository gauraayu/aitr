'use client';
import { useState } from 'react';
import { Search, ShieldAlert } from 'lucide-react';
import { Button, Card, CardHeader, Empty, Input, LoadingBlock, PageHeader, Table, Badge } from '@/components/ui';
import { STUDENT_COLUMNS, fmtD } from '@/components/AdminStudents';
import { api } from '@/lib/api';

/** Enrollment conflict & account recovery: find every account that used an enrollment number and resolve it. */
export default function Page() {
  const [en, setEn] = useState('');
  const [d, setD] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const find = async () => {
    if (!en.trim()) return;
    setBusy(true); setErr('');
    try { setD(await api.get(`/admin/enrollment/${encodeURIComponent(en.trim())}`)); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Enrollment Recovery" subtitle="Password recovery and enrollment-number conflicts — verify the student's identity before any change." />
      <Card className="p-5">
        <ol className="mb-4 grid gap-2 text-xs text-ink-muted md:grid-cols-4">
          {['Search the enrollment number the student gives you.', 'Verify identity with college records or the college ID card.', 'Forgotten password → Reset password. Someone else registered → deactivate, review, then Remove registration.', 'The enrollment number is released; the genuine student registers fresh. Old records stay with the removed account.'].map((t, i) => <li key={i} className="rounded-lg bg-ink-bg p-3"><b className="text-indigo-navy">Step {i + 1}.</b> {t}</li>)}
        </ol>
        <div className="flex gap-2">
          <div className="relative flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted" /><Input className="pl-8" placeholder="Enrollment number, e.g. EN2023CS0391" value={en} onChange={(e) => setEn(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && find()} data-testid="en-search" /></div>
          <Button onClick={find} loading={busy} data-testid="en-find">Search</Button>
        </div>
        {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      </Card>
      {busy && <LoadingBlock />}
      {d && (
        <>
          <Card>
            <CardHeader title={`Accounts using ${d.enrollmentNumber}`} icon={<ShieldAlert className="h-4 w-4" />} subtitle={d.master ? `Institution record: ${d.master.name ?? ''} · Roll ${d.master.rollNumber ?? '—'} · ${[d.master.branch, d.master.semester && `Sem ${d.master.semester}`, d.master.section].filter(Boolean).join(' / ')}` : 'No institution list record for this enrollment number'} />
            {d.accounts.length ? <Table compact rows={d.accounts} rowKey={(u: any) => u._id} testId="en-accounts" cols={STUDENT_COLUMNS(find)} /> : <Empty title="No active account" text="This enrollment number is free — the student can register now." />}
          </Card>
          {d.removed.length > 0 && (
            <Card>
              <CardHeader title="Removed registrations (preserved for investigation)" />
              <Table compact rows={d.removed} rowKey={(u: any) => u._id} testId="en-removed" cols={[
                { key: 'name', label: 'Name' }, { key: 'reg', label: 'Registered', render: (u: any) => fmtD(u.createdAt) },
                { key: 'rm', label: 'Removed', render: (u: any) => fmtD(u.removedRegistration?.at) }, { key: 'reason', label: 'Reason', render: (u: any) => <span className="text-xs">{u.removedRegistration?.reason}</span> },
                { key: 'attempts', label: 'Attempts kept', align: 'right', render: (u: any) => <Badge>{u.attempts}</Badge> },
              ]} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}
