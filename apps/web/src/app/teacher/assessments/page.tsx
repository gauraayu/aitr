'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Tabs, Empty, statusTone } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { fmtDateTime, STATUS_LABEL } from '@/lib/format';

export default function Assessments() {
  const [tab, setTab] = useState('active');
  const status = { active: 'DRAFT,SCHEDULED,PUBLISHED,LIVE,PAUSED', ended: 'ENDED,CANCELLED', templates: '' }[tab];
  const { data, error, loading, reload } = useApi<any[]>(tab === 'templates' ? '/assessments?templates=true' : `/assessments?status=${status}`);
  return (
    <>
      <PageHeader title="Assessments" subtitle="Create, schedule, publish and run tests." actions={<Link href="/teacher/assessments/new"><Button data-testid="create-assessment"><Plus className="h-4 w-4" /> Create assessment</Button></Link>} />
      <Card>
        <div className="px-4 pt-2"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'active', label: 'Draft & upcoming / live' }, { value: 'ended', label: 'Completed' }, { value: 'templates', label: 'Templates' }]} /></div>
        {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : (
          <Table rows={data} testId="assessment-table" onRowClick={(a: any) => (location.href = `/teacher/assessments/${a._id}`)} empty={<Empty title="Nothing here yet" action={<Link href="/teacher/assessments/new"><Button size="sm">Create assessment</Button></Link>} />} cols={[
            { key: 'title', label: 'Assessment', render: (a: any) => <span className="font-medium text-indigo-navy">{a.title}</span> },
            { key: 'c', label: 'Classroom', render: (a: any) => a.classroomId?.name },
            { key: 'kind', label: 'Type' },
            { key: 'status', label: 'Status', render: (a: any) => <Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge> },
            { key: 'code', label: 'Code', render: (a: any) => a.code?.value ? <span className="font-mono text-indigo">{a.code.value}</span> : '—' },
            { key: 'q', label: 'Questions', align: 'right', render: (a: any) => a.questionCount },
            { key: 'totalMarks', label: 'Marks', align: 'right' },
            { key: 'joined', label: 'Joined / Submitted', align: 'right', render: (a: any) => `${a.joined} / ${a.submitted}` },
            { key: 'startAt', label: 'Schedule', render: (a: any) => a.startedAt ? fmtDateTime(a.startedAt) : a.startAt ? fmtDateTime(a.startAt) : '—' },
          ]} />
        )}
      </Card>
    </>
  );
}
