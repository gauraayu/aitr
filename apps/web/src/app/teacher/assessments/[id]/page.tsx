'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Copy, QrCode, Monitor, RefreshCw, Ban, CheckCircle2, Radar, Pencil, Eye, Files, Trash2, XCircle, Download, BookTemplate, FileCheck2 } from 'lucide-react';
import { Button, Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Badge, Modal, Table, Field, Input, useConfirm, useToast, statusTone } from '@/components/ui';
import { BrandLogos } from '@/components/Brand';
import { useApi } from '@/lib/useApi';
import { api, download } from '@/lib/api';
import { fmtDateTime, STATUS_LABEL, TYPE_LABEL } from '@/lib/format';

export default function AssessmentDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: a, error, loading, reload } = useApi<any>(`/assessments/${id}`);
  const [qr, setQr] = useState<any>(null);
  const [projector, setProjector] = useState(false);
  const [expiry, setExpiry] = useState('');
  useEffect(() => { if (a?.code?.value) api.get(`/assessments/${id}/qr`).then(setQr).catch(() => null); }, [a?.code?.value, id]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !a) return <LoadingBlock rows={8} />;
  const codeAction = async (action: string, extra: any = {}) => { try { await api.post(`/assessments/${id}/code`, { action, ...extra }); toast('Joining code updated'); reload(); } catch (e: any) { toast(e.message, 'error'); } };
  const editable = ['DRAFT', 'SCHEDULED', 'PUBLISHED'].includes(a.status) && !a.startedAt;
  return (
    <>
      <PageHeader title={a.title} subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={statusTone(a.status)}>{STATUS_LABEL[a.status]}</Badge>{a.kind} · {a.questions.length} questions · {a.totalMarks} marks · {a.durationMin} min {a.isTemplate && <Badge tone="blue">Template</Badge>}</span>} actions={<>
        {['PUBLISHED', 'SCHEDULED', 'LIVE', 'PAUSED'].includes(a.status) && <Link href={`/teacher/live/${id}`}><Button data-testid="open-live"><Radar className="h-4 w-4" /> Live Proctoring</Button></Link>}
        {a.status === 'DRAFT' && !a.isTemplate && <Button data-testid="publish-now" onClick={async () => { try { await api.post(`/assessments/${id}/publish`); toast('Published'); reload(); } catch (e: any) { toast(e.message, 'error'); } }}><CheckCircle2 className="h-4 w-4" /> Publish</Button>}
        {['ENDED'].includes(a.status) && <Link href={`/teacher/results/${id}`}><Button><FileCheck2 className="h-4 w-4" /> Results</Button></Link>}
        {editable && <Link href={`/teacher/assessments/new?id=${id}`}><Button variant="outline"><Pencil className="h-4 w-4" /> Edit</Button></Link>}
        <Button variant="outline" onClick={async () => { const r = await api.post(`/assessments/${id}/preview`); window.open(`/exam/${r.attemptId}`, '_blank'); }}><Eye className="h-4 w-4" /> Preview as student</Button>
      </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Examination joining code" />
          {a.code?.value ? (
            <div className="space-y-4 p-5 text-center">
              <p className={`font-mono text-4xl font-bold tracking-widest ${a.code.enabled ? 'text-indigo' : 'text-ink-muted line-through'}`} data-testid="exam-code">{a.code.value}</p>
              {!a.code.enabled && <Badge tone="red">Disabled</Badge>}
              {a.code.joiningClosed && <Badge tone="amber">Joining closed</Badge>}
              {qr && <img src={qr.dataUrl} alt="QR code to join" className="mx-auto h-44 w-44" />}
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(a.code.value); toast('Code copied'); }}><Copy className="h-3.5 w-3.5" /> Copy</Button>
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(qr?.url ?? ''); toast('Join link copied'); }}><QrCode className="h-3.5 w-3.5" /> Share link</Button>
                <Button size="sm" variant="secondary" onClick={() => setProjector(true)}><Monitor className="h-3.5 w-3.5" /> Projector</Button>
                <Button size="sm" variant="outline" onClick={async () => (await confirm({ title: 'Regenerate code?', message: 'The old code will stop working.' })) && codeAction('regenerate')}><RefreshCw className="h-3.5 w-3.5" /> Regenerate</Button>
                {a.code.enabled ? <Button size="sm" variant="outline" onClick={() => codeAction('disable')}><Ban className="h-3.5 w-3.5" /> Disable</Button> : <Button size="sm" variant="outline" onClick={() => codeAction('enable')}>Enable</Button>}
              </div>
              <div className="flex items-end gap-2 text-left"><Field label="Code expiry" className="flex-1"><Input type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field><Button size="sm" variant="outline" className="mb-1" onClick={() => codeAction('expiry', { expiresAt: expiry ? new Date(expiry).toISOString() : null })}>Set</Button></div>
              {a.code.expiresAt && <p className="text-xs text-ink-muted">Expires {fmtDateTime(a.code.expiresAt)}</p>}
            </div>
          ) : <p className="p-5 text-sm text-ink-muted">The code is generated when you publish.</p>}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Questions" actions={<>
            <Button size="sm" variant="ghost" onClick={async () => { const c = await api.post(`/assessments/${id}/duplicate`); router.push(`/teacher/assessments/${c._id}`); }}><Files className="h-3.5 w-3.5" /> Duplicate</Button>
            <Button size="sm" variant="ghost" onClick={async () => { await api.post(`/assessments/${id}/duplicate`, { asTemplate: true, title: `${a.title} (template)` }); toast('Saved as template'); }}><BookTemplate className="h-3.5 w-3.5" /> Save as template</Button>
            {a.security?.requireSEB && a.code?.value && <Button size="sm" variant="ghost" onClick={() => download(`/assessments/${id}/seb-config`)}><Download className="h-3.5 w-3.5" /> SEB config</Button>}
            {!['LIVE', 'PAUSED', 'ENDED', 'CANCELLED'].includes(a.status) && a.status !== 'DRAFT' && <Button size="sm" variant="ghost" onClick={async () => { const r = await confirm({ title: 'Cancel assessment?', danger: true, reason: true }); if (r) { await api.post(`/assessments/${id}/cancel`, { reason: r.reason }); reload(); } }}><XCircle className="h-3.5 w-3.5" /> Cancel</Button>}
            {(a.status === 'DRAFT' || a.isTemplate) && <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: 'Delete this draft?', danger: true })) { await api.del(`/assessments/${id}`); router.push('/teacher/assessments'); } }}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>}
          </>} />
          <Table rows={a.questions} cols={[
            { key: 'i', label: '#', render: (q: any) => a.questions.indexOf(q) + 1 },
            { key: 'title', label: 'Question', render: (q: any) => <span className="line-clamp-2">{q.title}</span> },
            { key: 'type', label: 'Type', render: (q: any) => TYPE_LABEL[q.type] },
            { key: 'ans', label: 'Answer', render: (q: any) => <span className="font-mono text-xs">{q.dynamic?.enabled ? `= ${q.dynamic.formula} (per student)` : q.type === 'MULTI_BLANK' ? q.answer?.blanks?.map((b: any) => b.accepted[0]).join(' | ') : q.type === 'SQL' ? 'reference query' : ['CODING', 'DEBUGGING', 'CODE_COMPLETION'].includes(q.type) ? `${q.coding?.testCases?.length} test cases` : q.type === 'SHORT_ANSWER' ? 'manual' : q.answer?.value}</span> },
            { key: 'marks', label: 'Marks', align: 'right' },
          ]} />
          <div className="grid gap-3 border-t border-ink-line p-4 text-sm md:grid-cols-3">
            <p><span className="text-ink-muted">Start:</span> {a.startAt ? fmtDateTime(a.startAt) : 'When teacher starts'}</p>
            <p><span className="text-ink-muted">End:</span> {fmtDateTime(a.endAt)}</p>
            <p><span className="text-ink-muted">Result:</span> {{ INSTANT: 'Instant', AFTER_END: 'After exam ends', AFTER_REVIEW: 'After teacher review' }[a.resultMode as string]}</p>
            <p><span className="text-ink-muted">Security:</span> {a.security?.preset}{a.security?.fullscreenRequired ? ` · full screen (${a.security.fullscreenGraceSeconds}s)` : ''}</p>
            <p><span className="text-ink-muted">SEB:</span> {a.security?.requireSEB ? 'Required' : 'Not required'}</p>
            <p><span className="text-ink-muted">Pass marks:</span> {a.passMarks ?? '—'}</p>
          </div>
        </Card>
      </div>
      {projector && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-white" onClick={() => setProjector(false)}>
          <BrandLogos size="lg" />
          <p className="mt-10 text-2xl text-ink-muted">{a.title}</p>
          <p className="mt-4 font-mono text-[9rem] font-bold leading-none tracking-[0.15em] text-indigo">{a.code.value}</p>
          {qr && <img src={qr.dataUrl} alt="QR" className="mt-6 h-64 w-64" />}
          <p className="mt-6 text-lg text-ink-muted">Sign in → Join Assessment → enter the code · click anywhere to close</p>
        </div>
      )}
    </>
  );
}
