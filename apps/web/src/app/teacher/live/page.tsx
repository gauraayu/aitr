'use client';
import Link from 'next/link';
import { Radar } from 'lucide-react';
import { Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Empty, Button, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime, STATUS_LABEL } from '@/lib/format';

export default function LiveList() {
  const { data, error, loading, reload } = useApi<any[]>('/assessments?status=PUBLISHED,SCHEDULED,LIVE,PAUSED');
  const { data: inc } = useApi<any>('/live/incidents?reviewStatus=PENDING_REVIEW&limit=15');
  return (
    <>
      <PageHeader title="Live Proctoring" subtitle="Open the command centre for a running or ready examination." />
      <Card>
        <CardHeader title="Ready and running examinations" icon={<Radar className="h-4 w-4" />} />
        {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : (
          <Table rows={data} empty={<Empty title="No published examinations" text="Publish an assessment to get its joining code and monitor it here." action={<Link href="/teacher/assessments/new"><Button size="sm">Create assessment</Button></Link>} />} cols={[
            { key: 'title', label: 'Assessment', render: (a: any) => <Link href={`/teacher/live/${a._id}`} className="font-medium text-indigo hover:underline" data-testid="live-link">{a.title}</Link> },
            { key: 'c', label: 'Classroom', render: (a: any) => a.classroomId?.name },
            { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> },
            { key: 'code', label: 'Code', render: (a: any) => <span className="font-mono">{a.code?.value}</span> },
            { key: 'joined', label: 'Joined', align: 'right' }, { key: 'submitted', label: 'Submitted', align: 'right' },
            { key: 'go', label: '', render: (a: any) => <Link href={`/teacher/live/${a._id}`}><Button size="sm">Open</Button></Link> },
          ]} />
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader title="Flags pending review (all examinations)" />
        <Table compact rows={inc?.items ?? []} empty={<Empty title="Nothing pending" />} cols={[
          { key: 'at', label: 'Time', render: (r: any) => fmtDateTime(r.at) },
          { key: 's', label: 'Student', render: (r: any) => `${r.studentId?.name} (${r.studentId?.student?.rollNumber})` },
          { key: 'type', label: 'Type', render: (r: any) => <Badge tone="red">{r.type.replace(/_/g, ' ')}</Badge> },
          { key: 'a', label: 'Assessment', render: (r: any) => <Link className="text-indigo hover:underline" href={`/teacher/live/${r.assessmentId?._id}`}>{r.assessmentId?.title}</Link> },
        ]} />
      </Card>
    </>
  );
}
