'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Modal, Field, Input, useToast } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
export default function Institutions() {
  const { me } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/admin/institutions');
  const [f, setF] = useState<any>(null);
  const head = me?.role === 'HEAD_ADMIN';
  return (
    <>
      <PageHeader title="Institutions" subtitle="AITR is the default institution. The platform is ready for multiple institutions." actions={head && <Button onClick={() => setF({ name: '', code: '' })}><Plus className="h-4 w-4" /> Add institution</Button>} />
      <Card>{error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : <Table rows={data} cols={[{ key: 'name', label: 'Institution', render: (i: any) => <span className="font-medium">{i.name}{i.isDefault && <Badge tone="indigo" className="ml-2">Default</Badge>}</span> }, { key: 'code', label: 'Code' }, { key: 'contactEmail', label: 'Contact' }, { key: 'active', label: 'Status', render: (i: any) => <Badge tone={i.active ? 'green' : 'gray'}>{i.active ? 'Active' : 'Inactive'}</Badge> }, { key: 'e', label: '', render: (i: any) => head && <Button size="sm" variant="ghost" onClick={() => setF(i)}>Edit</Button> }]} />}</Card>
      <Modal open={!!f} onClose={() => setF(null)} title={f?._id ? 'Edit institution' : 'New institution'} footer={<Button onClick={async () => { try { if (f._id) await api.patch(`/admin/institutions/${f._id}`, { name: f.name, code: f.code, address: f.address, contactEmail: f.contactEmail, contactPhone: f.contactPhone, active: f.active }); else await api.post('/admin/institutions', f); toast('Saved'); setF(null); reload(); } catch (e: any) { toast(e.message, 'error'); } }}>Save</Button>}>
        {f && <div className="grid grid-cols-2 gap-3"><Field label="Name" className="col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Code"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field><Field label="Contact email"><Input value={f.contactEmail ?? ''} onChange={(e) => setF({ ...f, contactEmail: e.target.value })} /></Field><Field label="Contact phone"><Input value={f.contactPhone ?? ''} onChange={(e) => setF({ ...f, contactPhone: e.target.value })} /></Field><Field label="Address" className="col-span-2"><Input value={f.address ?? ''} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>}
      </Modal>
    </>
  );
}
