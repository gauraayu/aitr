'use client';
import Link from 'next/link';
import { Card, CardHeader, Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/format';
export default function Settings() {
  const { me } = useAuth();
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold text-indigo-navy">Settings</h1>
      <Card><CardHeader title="Profile" /><dl className="grid grid-cols-2 gap-3 p-5 text-sm">{[['Name', me?.name], ['Login ID', me?.loginId], ['Email', me?.email ?? '—'], ['Role', ROLE_LABEL[me?.role ?? '']], ['Department', me?.department?.name ?? '—'], ['Designation', me?.designation ?? '—']].map(([k, v]) => <div key={k as string}><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></Card>
      <Card><CardHeader title="Security" /><div className="p-5"><Link href="/change-password"><Button variant="outline">Change password</Button></Link></div></Card>
    </div>
  );
}