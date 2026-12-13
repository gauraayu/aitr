'use client';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Empty, Badge, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime, STATUS_LABEL } from '@/lib/format';
export default function Page() {
  const { data: d, error, loading, reload } = useApi<any>('/exam/my/dashboard');
  return <><PageHeader title="Upcoming Assessments" subtitle="You will need the joining code from your teacher." />
    <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !d ? <LoadingBlock /> : <Table rows={[...d.available, ...d.upcoming]} empty={<Empty title="Nothing upcoming" />} cols={[{ key: 'title', label: 'Assessment' }, { key: 'subject', label: 'Subject' }, { key: 'c', label: 'Classroom', render: (a: any) => a.classroomId?.name }, { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> }, { key: 'startAt', label: 'Start', render: (a: any) => a.startAt ? fmtDateTime(a.startAt) : 'When teacher starts' }, { key: 'durationMin', label: 'Duration', render: (a: any) => `${a.durationMin} min` }, { key: 'totalMarks', label: 'Marks', align: 'right' }]} />}</Card></>;
}
