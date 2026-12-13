'use client';
import { Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Badge, Button } from '@/components/ui';
import { useApi } from '@/lib/useApi';
export default function Health() {
  const { data: h, error, loading, reload } = useApi<any>('/admin/health');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !h) return <LoadingBlock />;
  const row = (name: string, ok: boolean, detail: string) => <li className="flex items-center justify-between px-5 py-3 text-sm"><span><b>{name}</b><span className="ml-2 text-ink-muted">{detail}</span></span><Badge tone={ok ? 'green' : 'red'}>{ok ? 'Operational' : 'Unavailable'}</Badge></li>;
  return <><PageHeader title="Examination System Health" actions={<Button variant="outline" onClick={reload}>Refresh</Button>} />
    <Card><CardHeader title="Services" subtitle="Optional services can be off — the core portal keeps working." />
      <ul className="divide-y divide-ink-line">
        {row('Application', h.application.ok, `uptime ${Math.round(h.application.uptimeSec / 60)} min · ${h.application.memoryMb} MB · ${h.application.env}`)}
        {row('Database (MongoDB)', h.database.ok, `ping ${h.database.pingMs} ms`)}
        {row('Socket.IO real-time', h.realtime.ok, `${h.realtime.connectedSockets} connected`)}
        {row('Background jobs', true, `${h.jobs.mode}${h.jobs.redis ? ' (Redis)' : ' (in-process fallback + DB sweeper)'}`)}
        {row('Compiler server', !!h.compiler.ok, h.compiler.ok ? `${h.compiler.backend} · running ${h.compiler.running} · queued ${h.compiler.queued} · executed ${h.compiler.executed} · failed ${h.compiler.failed}` : 'not reachable — coding questions cannot run')}
        {row('Camera/video server (Phase 2)', !!h.media.ok, h.media.ok ? `${h.media.publishers} streams` : 'not running — live video disabled; on-device detection still works')}
        {row('Active examination sessions', true, String(h.activeExamSessions))}
      </ul></Card></>;
}
