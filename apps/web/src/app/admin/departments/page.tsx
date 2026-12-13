'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Modal, Field, Input, useToast, useConfirm } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';
export default function Departments() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useApi<any[]>('/admin/departments');
  const [f, setF] = useState<any>(null);
  return (
    <>
      <PageHeader title="Departments" subtitle="Departments and their branches." actions={<Button onClick={() => setF({ name: '', code: '', branches: '' })}><Plus className="h-4 w-4" /> Add department</Button>} />
      <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : <Table rows={data} cols={[{ key: 'name', label: 'Department' }, { key: 'code', label: 'Code' }, { key: 'branches', label: 'Branches', render: (d: any) => (d.branches ?? []).join(', ') || '—' }, { key: 'active', label: 'Status', render: (d: any) => <Badge tone={d.active ? 'green' : 'gray'}>{d.active ? 'Active' : 'Inactive'}</Badge> }, { key: 'e', label: '', render: (d: any) => <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setF({ ...d, branches: (d.branches ?? []).join(', ') })}>Edit</Button><Button size="sm" variant="ghost" className="text-bad" onClick={async () => { if (await confirm({ title: `Delete ${d.name}?`, danger: true })) { try { await api.del(`/admin/departments/${d._id}`); reload(); } catch (e: any) { toast(e.message, 'error'); } } }}>Delete</Button></div> }]} />}</Card>
      <Modal open={!!f} onClose={() => setF(null)} title={f?._id ? 'Edit department' : 'New department'} footer={<Button onClick={async () => { try { const body = { name: f.name, code: f.code, branches: String(f.branches).split(',').map((s: string) => s.trim()).filter(Boolean) }; if (f._id) await api.patch(`/admin/departments/${f._id}`, body); else await api.post('/admin/departments', body); toast('Saved'); setF(null); reload(); } catch (e: any) { toast(e.message, 'error'); } }}>Save</Button>}>
        {f && <div className="grid gap-3"><Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Code"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field><Field label="Branches (comma separated)"><Input value={f.branches} onChange={(e) => setF({ ...f, branches: e.target.value })} /></Field></div>}
      </Modal>
    </>
  );
}
