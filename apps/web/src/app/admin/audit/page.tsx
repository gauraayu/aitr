'use client';
import { useState } from 'react';
import { Card, ErrorBox, LoadingBlock, PageHeader, Table, Pager, Input } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { qs } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
export default function Audit() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const { data, error, loading, reload } = useApi<any>(`/admin/audit-logs${qs({ page, limit: 50, action: action.toUpperCase() || undefined })}`);
  return <><PageHeader title="Audit Logs" subtitle="Every administrative and teacher action with user, time and reason." />
    <Card><div className="border-b border-ink-line p-4"><Input className="max-w-xs" placeholder="Filter by action, e.g. ATTEMPT_FORCE_SUBMIT" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} /></div>
      {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : <><Table compact rows={data.items} cols={[{ key: 'createdAt', label: 'Time', render: (r: any) => fmtDateTime(r.createdAt) }, { key: 'u', label: 'User', render: (r: any) => r.actorId ? `${r.actorId.name} (${r.actorId.role})` : '—' }, { key: 'action', label: 'Action', render: (r: any) => <span className="font-mono text-xs">{r.action}</span> }, { key: 'targetType', label: 'Target' }, { key: 'reason', label: 'Reason' }, { key: 'ip', label: 'IP' }]} /><Pager page={page} total={data.total} limit={50} onPage={setPage} /></>}
    </Card></>;
}
