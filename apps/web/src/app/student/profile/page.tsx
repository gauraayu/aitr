'use client';
import Link from 'next/link';
import { Card, CardHeader, Button, Table } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
export default function Profile() {
  const { me } = useAuth();
  const { data: classes } = useApi<any[]>('/exam/my/classrooms');
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold text-indigo-navy">Profile</h1>
      <Card><CardHeader title="My details" /><dl className="grid grid-cols-2 gap-3 p-5 text-sm">{[['Name', me?.name], ['Login ID', me?.loginId], ['Email', me?.email ?? '—'], ['Roll number', me?.student?.rollNumber], ['Enrollment number', me?.student?.enrollmentNumber ?? '—'], ['Branch', me?.student?.branch ?? '—'], ['Semester', me?.student?.semester ?? '—'], ['Section', me?.student?.section ?? '—']].map(([k, v]) => <div key={k as string}><dt className="text-xs text-ink-muted">{k}</dt><dd className="font-medium">{v as any}</dd></div>)}</dl></Card>
      <Card><CardHeader title="My classrooms" /><Table rows={classes ?? []} cols={[{ key: 'name', label: 'Classroom' }, { key: 'subject', label: 'Subject' }, { key: 't', label: 'Teacher', render: (c: any) => c.teacherId?.name }]} /></Card>
      <Card><CardHeader title="Security" /><div className="p-5"><Link href="/change-password"><Button variant="outline">Change password</Button></Link></div></Card>
    </div>
  );
}