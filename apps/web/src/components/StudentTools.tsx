'use client';
import { useState } from 'react';
import { Upload, UserPlus, Download, KeyRound } from 'lucide-react';
import { Button, Field, Input, Modal, Select, Table, Badge, useToast } from './ui';
import { api, download } from '@/lib/api';

export function CredentialsList({ items }: { items: { name: string; rollNumber?: string; loginId: string; temporaryPassword: string }[] }) {
  const csv = () => {
    const rows = [['Name', 'Roll Number', 'Login ID', 'Temporary Password'], ...items.map((i) => [i.name, i.rollNumber ?? '', i.loginId, i.temporaryPassword])];
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'student-credentials.csv';
    a.click();
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
        <span><KeyRound className="mr-1 inline h-3.5 w-3.5" /> Temporary passwords are shown only once. Students must change them at first sign-in.</span>
        <Button size="sm" variant="outline" onClick={csv}><Download className="h-3.5 w-3.5" /> CSV</Button>
      </div>
      <Table compact rows={items} rowKey={(r) => r.loginId} testId="credentials" cols={[{ key: 'name', label: 'Name' }, { key: 'rollNumber', label: 'Roll No.' }, { key: 'loginId', label: 'Login ID', render: (r) => <span className="font-mono">{r.loginId}</span> }, { key: 'temporaryPassword', label: 'Temporary password', render: (r) => <span className="font-mono">{r.temporaryPassword}</span> }]} />
    </div>
  );
}

export function AddStudent({ classroomId, onDone }: { classroomId?: string; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ name: '', rollNumber: '', enrollmentNumber: '', studentId: '', email: '', branch: '', semester: '', section: '' });
  const [created, setCreated] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <Button size="sm" onClick={() => { setCreated(null); setOpen(true); }} data-testid="add-student"><UserPlus className="h-4 w-4" /> Add student</Button>
      <Modal open={open} onClose={() => { setOpen(false); if (created) onDone(); }} title="Add student" size="lg"
        footer={created ? <Button onClick={() => { setOpen(false); onDone(); }}>Done</Button> : <><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button data-testid="student-save" onClick={async () => {
          try { const r = await api.post('/students', { ...f, semester: f.semester || undefined, classroomId }); setCreated([{ name: r.student.name, rollNumber: f.rollNumber, loginId: r.loginId, temporaryPassword: r.temporaryPassword }]); setF({ name: '', rollNumber: '' }); toast('Student created'); } catch (e: any) { toast(e.message, 'error'); }
        }}>Create student</Button></>}>
        {created ? <CredentialsList items={created} /> : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Full name" required className="col-span-2"><Input value={f.name} onChange={set('name')} data-testid="st-name" /></Field>
            <Field label="Roll number" required><Input value={f.rollNumber} onChange={set('rollNumber')} data-testid="st-roll" /></Field>
            <Field label="Enrollment number"><Input value={f.enrollmentNumber ?? ''} onChange={set('enrollmentNumber')} /></Field>
            <Field label="Student ID (login ID)" hint="Roll number is used if empty"><Input value={f.studentId ?? ''} onChange={set('studentId')} /></Field>
            <Field label="Email"><Input type="email" value={f.email ?? ''} onChange={set('email')} /></Field>
            <Field label="Branch"><Input value={f.branch ?? ''} onChange={set('branch')} /></Field>
            <Field label="Semester"><Select value={f.semester ?? ''} onChange={set('semester')}><option value="">—</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            <Field label="Section"><Input value={f.section ?? ''} onChange={set('section')} /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}

export function BulkUpload({ classroomId, onDone }: { classroomId?: string; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const send = async (commit: boolean) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (classroomId) fd.append('classroomId', classroomId);
      if (commit) fd.append('commit', 'true');
      const r = await api.upload('/students/import', fd);
      if (commit) { setResult(r); toast(`${r.createdCount} students created`); } else setPreview(r);
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const reset = () => { setFile(null); setPreview(null); setResult(null); };
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => { reset(); setOpen(true); }} data-testid="bulk-students"><Upload className="h-4 w-4" /> Upload Excel / CSV</Button>
      <Modal open={open} onClose={() => { setOpen(false); if (result) onDone(); }} title="Upload students" size="xl"
        footer={result ? <Button onClick={() => { setOpen(false); onDone(); }}>Done</Button> : <><Button variant="outline" onClick={() => download('/students/template', 'student-template.xlsx')}><Download className="h-4 w-4" /> Sample template</Button>{preview ? <Button onClick={() => send(true)} loading={busy} disabled={!preview.valid} data-testid="import-confirm">Import {preview.valid} students</Button> : <Button onClick={() => send(false)} loading={busy} disabled={!file} data-testid="import-preview">Preview</Button>}</>}>
        {result ? (
          <div className="space-y-3">
            <p className="text-sm">Created <b>{result.createdCount}</b> · enrolled existing <b>{result.enrolledExisting}</b> · skipped <b>{result.skipped}</b></p>
            {result.created.length > 0 && <CredentialsList items={result.created} />}
          </div>
        ) : (
          <div className="space-y-4">
            <input type="file" accept=".xlsx,.csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} data-testid="import-file" className="block text-sm" />
            {preview && (
              <>
                <p className="text-sm"><Badge tone="green">{preview.valid} valid</Badge> <Badge tone="red">{preview.invalid} with errors</Badge></p>
                <Table compact rows={preview.preview} rowKey={(r: any) => String(r.row)} cols={[
                  { key: 'row', label: 'Row' }, { key: 'name', label: 'Name' }, { key: 'rollNumber', label: 'Roll No.' }, { key: 'loginId', label: 'Login ID' },
                  { key: 's', label: 'Status', render: (r: any) => r.errors.length ? <span className="text-xs text-bad">{r.errors.join('; ')}</span> : r.exists ? <Badge tone="amber">Exists — will be enrolled</Badge> : <Badge tone="green">OK</Badge> },
                ]} />
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
