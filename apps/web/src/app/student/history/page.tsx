'use client';
import Link from 'next/link';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Empty, Badge, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime, STATUS_LABEL } from '@/lib/format';
export default function Page() {
  const { data: d, error, loading, reload } = useApi<any>('/exam/my/dashboard');
  return <><PageHeader title="Assessment History" />
    <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !d ? <LoadingBlock /> : <Table rows={d.completed} empty={<Empty title="No assessments attempted yet" />} cols={[{ key: 't', label: 'Assessment', render: (a: any) => a.assessment?.title }, { key: 'subject', label: 'Subject', render: (a: any) => a.assessment?.subject }, { key: 'submittedAt', label: 'Submitted', render: (a: any) => fmtDateTime(a.submittedAt) }, { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> }, { key: 'r', label: 'Result', render: (a: any) => a.resultPublished ? <Link className="text-indigo hover:underline" href={`/student/results/${a.id}`}>{a.score} / {a.maxScore}</Link> : <span className="text-xs text-ink-muted">Awaiting publication</span> }]} />}</Card></>;
}
