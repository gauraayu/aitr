'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Table, Modal } from '@/components/ui';
import { ClassroomForm } from '@/components/Classroom';
import { useApi } from '@/lib/useApi';
export default function AdminClassrooms() {
  const { data, error, loading, reload } = useApi<any[]>('/classrooms');
  const [f, setF] = useState<any>(null);
  return (
    <>
      <PageHeader title="Classrooms" subtitle="All classrooms in the institution with their assigned teachers." actions={<Button onClick={() => setF({})}><Plus className="h-4 w-4" /> New classroom</Button>} />
      <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : <Table rows={data} cols={[{ key: 'name', label: 'Classroom' }, { key: 'subject', label: 'Subject' }, { key: 'd', label: 'Department', render: (c: any) => c.departmentId?.code ?? '—' }, { key: 't', label: 'Teacher', render: (c: any) => c.teacherId?.name }, { key: 'studentCount', label: 'Students', align: 'right' }, { key: 'e', label: '', render: (c: any) => <Button size="sm" variant="ghost" onClick={() => setF(c)}>Edit</Button> }]} />}</Card>
      <Modal open={!!f} onClose={() => setF(null)} title={f?._id ? 'Edit classroom' : 'New classroom'} size="lg">{f && <ClassroomForm admin initial={f._id ? f : undefined} onSaved={() => { setF(null); reload(); }} onCancel={() => setF(null)} />}</Modal>
    </>
  );
}
