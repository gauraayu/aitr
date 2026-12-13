'use client';
import Link from 'next/link';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Empty, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime, STATUS_LABEL } from '@/lib/format';
export default function ResultsList() {
  const { data, error, loading, reload } = useApi<any[]>('/assessments?status=LIVE,PAUSED,ENDED');
  return (
    <>
      <PageHeader title="Results & Evaluation" subtitle="Review answers, add marks for short answers, publish results." />
      <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : (
        <Table rows={data} empty={<Empty title="No submissions yet" />} onRowClick={(a: any) => (location.href = `/teacher/results/${a._id}`)} cols={[
          { key: 'title', label: 'Assessment', render: (a: any) => <Link className="font-medium text-indigo hover:underline" href={`/teacher/results/${a._id}`}>{a.title}</Link> },
          { key: 'c', label: 'Classroom', render: (a: any) => a.classroomId?.name },
          { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> },
          { key: 'resultMode', label: 'Result mode', render: (a: any) => ({ INSTANT: 'Instant', AFTER_END: 'After end', AFTER_REVIEW: 'After review' } as any)[a.resultMode] },
          { key: 'submitted', label: 'Submitted', align: 'right' },
          { key: 'endedAt', label: 'Ended', render: (a: any) => fmtDateTime(a.endedAt) },
        ]} />
      )}</Card>
    </>
  );
}
