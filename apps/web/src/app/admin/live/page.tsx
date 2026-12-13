'use client';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Empty, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime, STATUS_LABEL } from '@/lib/format';
export default function AdminLive() {
  const { data, error, loading, reload } = useApi<any[]>('/admin/live-exams');
  return <><PageHeader title="Live Examinations" subtitle="Published and running examinations across the institution." />
    <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : <Table rows={data} empty={<Empty title="No live examinations right now" />} onRowClick={(a: any) => window.open(`/teacher/live/${a._id}`, '_self')} cols={[{ key: 'title', label: 'Examination' }, { key: 't', label: 'Teacher', render: (a: any) => a.teacherId?.name }, { key: 'c', label: 'Classroom', render: (a: any) => a.classroomId?.name }, { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> }, { key: 'startedAt', label: 'Started', render: (a: any) => fmtDateTime(a.startedAt) }, { key: 'n', label: 'In progress / Submitted', render: (a: any) => `${(a.attempts.IN_PROGRESS ?? 0) + (a.attempts.SECURITY_LOCKED ?? 0)} / ${(a.attempts.SUBMITTED ?? 0) + (a.attempts.AUTO_SUBMITTED ?? 0)}` }]} />}</Card></>;
}
