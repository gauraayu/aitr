'use client';
import { useState } from 'react';
import { Plus, Upload, Search, Copy, Archive, History, Pencil, Download, Image as ImageIcon, Shuffle } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Table, Badge, Input, Select, Pager, Modal, useToast, Field, Toggle } from '@/components/ui';
import { QuestionEditor, emptyQuestion, toPayload, fromServer } from '@/components/QuestionEditor';
import { useApi } from '@/lib/useApi';
import { api, download, qs } from '@/lib/api';
import { TYPE_LABEL, fmtDateTime } from '@/lib/format';

export default function QuestionBank() {
  const toast = useToast();
  const [f, setF] = useState({ q: '', type: '', difficulty: '', subject: '', topic: '', scope: 'mine', includeUnsaved: '', archived: '' });
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<any>(`/questions${qs({ ...f, page, limit: 20 })}`);
  const [edit, setEdit] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [imp, setImp] = useState<{ file?: File; preview?: any; result?: any; bank: string } | null>(null);
  const [versions, setVersions] = useState<any[] | null>(null);
  const set = (k: string) => (e: any) => { setF({ ...f, [k]: e.target.value }); setPage(1); };

  const save = async () => {
    setBusy(true);
    try {
      const body = { ...toPayload(edit), savedToBank: true };
      if (edit._id) await api.put(`/questions/${edit._id}`, body); else await api.post('/questions', body);
      toast('Question saved');
      setEdit(null);
      reload();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const runImport = async (commit: boolean) => {
    if (!imp?.file) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', imp.file); fd.append('bank', imp.bank || 'Imported'); if (commit) fd.append('commit', 'true');
      const r = await api.upload('/questions/import', fd);
      setImp({ ...imp, ...(commit ? { result: r } : { preview: r }) });
      if (commit) { toast(`${r.imported} questions imported`); reload(); }
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Question Bank" subtitle="Every question carries its correct answer. No MCQs — integer, numerical, fill-in, coding, SQL and more." actions={<>
        <Button variant="outline" onClick={() => download('/questions/import/template', 'question-template.xlsx')}><Download className="h-4 w-4" /> Excel template</Button>
        <Button variant="secondary" onClick={() => setImp({ bank: 'Imported' })} data-testid="import-questions"><Upload className="h-4 w-4" /> Import</Button>
        <Button onClick={() => setEdit(emptyQuestion())} data-testid="new-question"><Plus className="h-4 w-4" /> Add question</Button>
      </>} />
      <Card>
        <div className="grid gap-3 border-b border-ink-line p-4 md:grid-cols-6">
          <div className="relative md:col-span-2"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-9" placeholder="Search questions" value={f.q} onChange={set('q')} /></div>
          <Select value={f.type} onChange={set('type')}><option value="">All types</option>{Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          <Select value={f.difficulty} onChange={set('difficulty')}><option value="">Any difficulty</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option></Select>
          <Select value={f.subject} onChange={set('subject')}><option value="">All subjects</option>{data?.facets?.subjects?.filter(Boolean).map((s: string) => <option key={s}>{s}</option>)}</Select>
          <Select value={f.scope} onChange={set('scope')}><option value="mine">My questions</option><option value="shared">Shared with me</option><option value="all">All accessible</option></Select>
          <label className="flex items-center gap-2 text-xs text-ink-muted md:col-span-3"><input type="checkbox" checked={!!f.includeUnsaved} onChange={(e) => setF({ ...f, includeUnsaved: e.target.checked ? 'true' : '' })} /> Include on-the-spot questions not saved to the bank (all my old questions)</label>
          <label className="flex items-center gap-2 text-xs text-ink-muted md:col-span-3"><input type="checkbox" checked={!!f.archived} onChange={(e) => setF({ ...f, archived: e.target.checked ? 'true' : '' })} /> Show archived</label>
        </div>
        {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !data ? <LoadingBlock /> : (
          <>
            <Table rows={data.items} testId="question-table" cols={[
              { key: 'title', label: 'Question', render: (q: any) => <div className="max-w-xl"><p className="line-clamp-2">{q.title}</p>{q.imageUrl && <ImageIcon className="mt-1 inline h-3.5 w-3.5 text-ink-muted" />}{q.dynamic?.enabled && <Badge tone="blue" className="ml-1"><Shuffle className="h-3 w-3" /> per-student values</Badge>}{!q.savedToBank && <Badge tone="amber" className="ml-1">on-the-spot</Badge>}</div> },
              { key: 'type', label: 'Type', render: (q: any) => <Badge tone="indigo">{TYPE_LABEL[q.type]}</Badge> },
              { key: 'topic', label: 'Topic', render: (q: any) => q.topic ?? '—' },
              { key: 'difficulty', label: 'Level', render: (q: any) => <Badge tone={q.difficulty === 'EASY' ? 'green' : q.difficulty === 'HARD' ? 'red' : 'amber'}>{q.difficulty}</Badge> },
              { key: 'marks', label: 'Marks', align: 'right' },
              { key: 'timesUsed', label: 'Used', align: 'right' },
              { key: 'v', label: 'Ver.', align: 'right', render: (q: any) => `v${q.version}` },
              { key: 'a', label: '', render: (q: any) => <div className="flex gap-1">
                <button aria-label="Edit" title="Edit" className="rounded p-1 text-ink-muted hover:bg-ink-bg hover:text-indigo" onClick={async () => setEdit(fromServer(await api.get(`/questions/${q._id}`)))}><Pencil className="h-4 w-4" /></button>
                <button aria-label="Duplicate" title="Duplicate" className="rounded p-1 text-ink-muted hover:bg-ink-bg hover:text-indigo" onClick={async () => { await api.post(`/questions/${q._id}/duplicate`); toast('Duplicated'); reload(); }}><Copy className="h-4 w-4" /></button>
                <button aria-label="Versions" title="Version history" className="rounded p-1 text-ink-muted hover:bg-ink-bg hover:text-indigo" onClick={async () => setVersions(await api.get(`/questions/${q._id}/versions`))}><History className="h-4 w-4" /></button>
                <button aria-label="Archive" title={q.archived ? 'Restore' : 'Archive'} className="rounded p-1 text-ink-muted hover:bg-ink-bg hover:text-bad" onClick={async () => { await api.post(`/questions/${q._id}/archive`, { archived: !q.archived }); toast(q.archived ? 'Restored' : 'Archived'); reload(); }}><Archive className="h-4 w-4" /></button>
              </div> },
            ]} />
            <Pager page={page} total={data.total} limit={20} onPage={setPage} />
          </>
        )}
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?._id ? 'Edit question' : 'Add question'} size="xl" footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy} onClick={save} data-testid="question-save">Save question</Button></>}>
        {edit && <QuestionEditor value={edit} onChange={setEdit} />}
      </Modal>
      <Modal open={!!imp} onClose={() => setImp(null)} title="Import questions from Excel / CSV" size="xl" footer={imp?.result ? <Button onClick={() => setImp(null)}>Done</Button> : imp?.preview ? <Button loading={busy} onClick={() => runImport(true)} disabled={!imp.preview.valid} data-testid="q-import-confirm">Import {imp.preview.valid} valid questions</Button> : <Button loading={busy} disabled={!imp?.file} onClick={() => runImport(false)} data-testid="q-import-preview">Preview</Button>}>
        {imp && (imp.result ? (
          <div className="space-y-2 text-sm"><p>Imported <b>{imp.result.imported}</b>, skipped <b>{imp.result.skipped}</b>.</p>{imp.result.failedRows.map((r: any) => <p key={r.row} className="text-xs text-bad">Row {r.row}: {r.errors.join('; ')}</p>)}</div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="File (.xlsx or .csv)"><input type="file" accept=".xlsx,.csv" onChange={(e) => setImp({ ...imp, file: e.target.files?.[0], preview: undefined })} data-testid="q-import-file" className="text-sm" /></Field>
              <Field label="Bank name"><Input value={imp.bank} onChange={(e) => setImp({ ...imp, bank: e.target.value })} /></Field>
            </div>
            {imp.preview && (
              <>
                <p className="text-sm"><Badge tone="green">{imp.preview.valid} valid</Badge> <Badge tone="red">{imp.preview.invalid} with errors</Badge></p>
                <Table compact rows={imp.preview.preview} rowKey={(r: any) => String(r.row)} cols={[
                  { key: 'row', label: 'Row' }, { key: 'type', label: 'Type' }, { key: 'title', label: 'Question', render: (r: any) => <span className="line-clamp-1 max-w-sm">{r.title}</span> }, { key: 'marks', label: 'Marks' },
                  { key: 's', label: 'Validation', render: (r: any) => r.errors.length ? <span className="text-xs text-bad">{r.errors.join('; ')}</span> : r.warnings.length ? <span className="text-xs text-warn">{r.warnings.join('; ')}</span> : <Badge tone="green">OK</Badge> },
                ]} />
              </>
            )}
          </div>
        ))}
      </Modal>
      <Modal open={!!versions} onClose={() => setVersions(null)} title="Version history" size="lg">
        <Table rows={versions ?? []} cols={[{ key: 'version', label: 'Version', render: (v: any) => `v${v.version}` }, { key: 'createdAt', label: 'Saved', render: (v: any) => fmtDateTime(v.createdAt) }, { key: 't', label: 'Question', render: (v: any) => v.snapshot.title }, { key: 'a', label: 'Answer', render: (v: any) => v.snapshot.answer?.value ?? (v.snapshot.dynamic?.enabled ? `formula: ${v.snapshot.dynamic.formula}` : '—') }]} />
        <p className="mt-3 text-xs text-ink-muted">Published assessments keep the version they were published with, so edits never change past results.</p>
      </Modal>
    </>
  );
}
