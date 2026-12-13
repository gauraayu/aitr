'use client';
import { useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText, Eye } from 'lucide-react';
import { Button, Card, CardHeader, Field, Select, Input, Table, Badge, useToast, LoadingBlock, Stat } from './ui';
import { api, download, qs } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { fmtDateTime } from '@/lib/format';

const KINDS = [
  { k: 'CLASSROOM', label: 'Classroom report (daily / weekly / monthly / semester)', needs: ['classroom', 'period'] },
  { k: 'ASSESSMENT', label: 'Assessment report (marks, time per question, question analysis, flags)', needs: ['assessment'] },
  { k: 'STUDENT', label: 'Individual student report', needs: ['student', 'period'] },
  { k: 'CONSOLIDATED_STUDENT', label: 'Consolidated monthly student report (all subjects & teachers you can see)', needs: ['student', 'period'] },
  { k: 'GRADES', label: 'Academic & engagement grade report', needs: ['classroom', 'period'] },
  { k: 'LEADERBOARD', label: 'Leaderboard report (Top 3 + full ranking)', needs: ['assessment'] },
  { k: 'INCIDENTS', label: 'Proctoring report (inactivity, head movement, camera, full-screen, copy-paste, auto-submission, flags & warnings)', needs: ['classroom', 'period', 'focus'] },
  { k: 'TEACHER', label: 'Teacher-wise report', needs: ['period'] },
  { k: 'INSTITUTION', label: 'Institutional academic report (admins)', needs: ['period'], admin: true },
];
const FOCUS = ['Inactivity', 'Head Movement', 'Camera Proctoring', 'Full-Screen Violation', 'Copy-Paste Violation', 'Automatic Submission', 'Flags and Warnings', 'Student Activity'];

export function ReportsCenter({ admin, initialClassroom }: { admin?: boolean; initialClassroom?: string }) {
  const toast = useToast();
  const { data: classes } = useApi<any[]>('/classrooms');
  const [p, setP] = useState<any>({ kind: 'CLASSROOM', period: 'weekly', classroomId: initialClassroom ?? '', assessmentId: '', studentId: '', focus: 'Flags and Warnings', from: '', to: '' });
  const { data: assessments } = useApi<any[]>(['ASSESSMENT', 'LEADERBOARD'].includes(p.kind) ? `/assessments${qs({ status: 'LIVE,PAUSED,ENDED,PUBLISHED' })}` : null, [p.kind]);
  const { data: students } = useApi<any>(['STUDENT', 'CONSOLIDATED_STUDENT'].includes(p.kind) ? `/students${qs({ classroomId: p.classroomId, limit: 200 })}` : null, [p.kind, p.classroomId]);
  const { data: history, reload } = useApi<any[]>('/reports/history');
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (!p.classroomId && classes?.[0]) setP((x: any) => ({ ...x, classroomId: classes[0]._id })); }, [classes, p.classroomId]);
  const kind = KINDS.find((k) => k.k === p.kind)!;
  const params = () => qs({ kind: p.kind, period: p.period, from: p.from || undefined, to: p.to || undefined, classroomId: kind.needs.includes('classroom') || p.kind === 'STUDENT' ? p.classroomId : undefined, assessmentId: kind.needs.includes('assessment') ? p.assessmentId : undefined, studentId: kind.needs.includes('student') ? p.studentId : undefined, focus: kind.needs.includes('focus') ? p.focus : undefined });
  const go = async (format: string) => {
    setBusy(format);
    try {
      if (format === 'json') setPreview(await api.get(`/reports/generate${params()}`));
      else { await download(`/reports/generate${params()}&format=${format}`); reload(); }
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(''); }
  };
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Generate report" subtitle="All figures are calculated from live database records." />
        <div className="grid gap-4 p-5 md:grid-cols-3">
          <Field label="Report" className="md:col-span-3"><Select value={p.kind} onChange={(e) => { setP({ ...p, kind: e.target.value }); setPreview(null); }} data-testid="report-kind">{KINDS.filter((k) => admin || !k.admin).map((k) => <option key={k.k} value={k.k}>{k.label}</option>)}</Select></Field>
          {(kind.needs.includes('classroom') || ['STUDENT', 'CONSOLIDATED_STUDENT'].includes(p.kind)) && <Field label={p.kind === 'CONSOLIDATED_STUDENT' ? 'Find student in class' : 'Academic group'}><Select value={p.classroomId} onChange={(e) => setP({ ...p, classroomId: e.target.value })} data-testid="report-classroom">{classes?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select></Field>}
          {kind.needs.includes('assessment') && <Field label="Assessment"><Select value={p.assessmentId} onChange={(e) => setP({ ...p, assessmentId: e.target.value })}><option value="">Select…</option>{assessments?.map((a) => <option key={a._id} value={a._id}>{a.title}</option>)}</Select></Field>}
          {kind.needs.includes('student') && <Field label="Student"><Select value={p.studentId} onChange={(e) => setP({ ...p, studentId: e.target.value })}><option value="">Select…</option>{students?.items?.map((s: any) => <option key={s._id} value={s._id}>{s.student?.rollNumber} — {s.name}</option>)}</Select></Field>}
          {kind.needs.includes('focus') && <Field label="Focus"><Select value={p.focus} onChange={(e) => setP({ ...p, focus: e.target.value })}>{FOCUS.map((f) => <option key={f}>{f}</option>)}</Select></Field>}
          {kind.needs.includes('period') && <Field label="Period"><Select value={p.period} onChange={(e) => setP({ ...p, period: e.target.value })} data-testid="report-period"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="semester">Semester</option><option value="custom">Custom range</option></Select></Field>}
          {kind.needs.includes('period') && <Field label={p.period === 'custom' ? 'From' : 'Start date (optional)'}><Input type="date" value={p.from} onChange={(e) => setP({ ...p, from: e.target.value })} /></Field>}
          {kind.needs.includes('period') && p.period === 'custom' && <Field label="To"><Input type="date" value={p.to} onChange={(e) => setP({ ...p, to: e.target.value })} /></Field>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-ink-line px-5 py-3">
          <Button variant="secondary" loading={busy === 'json'} onClick={() => go('json')} data-testid="report-preview"><Eye className="h-4 w-4" /> Preview</Button>
          <Button loading={busy === 'pdf'} onClick={() => go('pdf')} data-testid="report-pdf"><FileDown className="h-4 w-4" /> PDF</Button>
          <Button variant="success" loading={busy === 'xlsx'} onClick={() => go('xlsx')} data-testid="report-xlsx"><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
          <Button variant="outline" loading={busy === 'csv'} onClick={() => go('csv')} data-testid="report-csv"><FileText className="h-4 w-4" /> CSV</Button>
        </div>
      </Card>
      {preview && (
        <Card data-testid="report-preview-card">
          <CardHeader title={preview.title} subtitle={preview.subtitle} />
          <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">{preview.summary.filter((s: any) => s.value !== '').map((s: any) => <Stat key={s.label} label={s.label} value={s.value} />)}</div>
          {preview.tables.map((t: any) => (
            <div key={t.name} className="border-t border-ink-line">
              <p className="px-5 pt-4 text-sm font-semibold text-indigo-navy">{t.name} <span className="font-normal text-ink-muted">({t.rows.length})</span></p>
              <div className="max-h-80 overflow-y-auto"><Table compact rows={t.rows.slice(0, 100)} rowKey={(_: any, i: number) => String(i)} cols={t.columns.map((c: any) => ({ key: c.key, label: c.label, align: c.align }))} /></div>
            </div>
          ))}
        </Card>
      )}
      <Card><CardHeader title="Recently generated" />{!history ? <LoadingBlock /> : <Table compact rows={history} cols={[{ key: 'createdAt', label: 'When', render: (r: any) => fmtDateTime(r.createdAt) }, { key: 'kind', label: 'Report' }, { key: 'format', label: 'Format', render: (r: any) => <Badge>{r.format?.toUpperCase()}</Badge> }, { key: 'by', label: 'By', render: (r: any) => r.generatedBy?.name }]} />}</Card>
    </div>
  );
}
