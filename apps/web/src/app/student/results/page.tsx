'use client';
import Link from 'next/link';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Empty } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime } from '@/lib/format';
export default function Page() {
  const { data: d, error, loading, reload } = useApi<any>('/exam/my/dashboard');
  return <><PageHeader title="My Results" subtitle="Only results published by your teacher are shown." />
    <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !d ? <LoadingBlock /> : <Table rows={d.completed.filter((a: any) => a.resultPublished)} empty={<Empty title="No published results yet" />} cols={[{ key: 't', label: 'Assessment', render: (a: any) => <Link className="text-indigo hover:underline" href={`/student/results/${a.id}`}>{a.assessment?.title}</Link> }, { key: 'subject', label: 'Subject', render: (a: any) => a.assessment?.subject }, { key: 'submittedAt', label: 'Date', render: (a: any) => fmtDateTime(a.submittedAt) }, { key: 's', label: 'Score', align: 'right', render: (a: any) => `${a.score} / ${a.maxScore}` }, { key: 'p', label: '%', align: 'right', render: (a: any) => `${Math.round((a.score / a.maxScore) * 1000) / 10}%` }]} />}</Card></>;
}
