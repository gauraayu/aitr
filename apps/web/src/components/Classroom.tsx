'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Plus, PlayCircle, StopCircle, Users } from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, PageHeader, Empty, Modal, Field, Input, Select, Textarea, Badge, useToast } from '@/components/ui';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';
import { fmtTime } from '@/lib/format';
import { useAuth } from '@/lib/auth';

export function ClassroomForm({ initial, onSaved, onCancel, admin }: { initial?: any; onSaved: () => void; onCancel: () => void; admin?: boolean }) {
  const toast = useToast();
  const { data: depts } = useApi<any[]>(admin ? '/admin/departments' : null);
  const { data: teachers } = useApi<any>(admin ? '/admin/users?role=TEACHER&limit=200' : null);
  const [f, setF] = useState<any>(initial ?? { name: '', course: 'B.Tech', subject: '', branch: '', semester: '', section: '', academicYear: '', academicSession: '2026-27', room: '', capacity: 120, departmentId: '', teacherId: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f, semester: f.semester || undefined, departmentId: typeof f.departmentId === 'object' ? f.departmentId?._id : f.departmentId || undefined, teacherId: typeof f.teacherId === 'object' ? f.teacherId?._id : f.teacherId || undefined };
      if (initial?._id) await api.patch(`/classrooms/${initial._id}`, body); else await api.post('/classrooms', body);
      toast('Class saved — registered students with matching branch, semester and section are added automatically');
      onSaved();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Class name" required className="col-span-2"><Input value={f.name} onChange={set('name')} placeholder="B.Tech CSE — Third Year — Section A" data-testid="cls-name" /></Field>
      <Field label="Subject" required><Input value={f.subject} onChange={set('subject')} data-testid="cls-subject" /></Field>
      <Field label="Course"><Input value={f.course ?? ''} onChange={set('course')} placeholder="B.Tech" /></Field>
      <Field label="Branch"><Input value={f.branch ?? ''} onChange={set('branch')} /></Field>
      <Field label="Semester"><Select value={f.semester ?? ''} onChange={set('semester')}><option value="">—</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <Field label="Section"><Input value={f.section ?? ''} onChange={set('section')} /></Field>
      <Field label="Academic year"><Input value={f.academicYear ?? ''} onChange={set('academicYear')} placeholder="Third Year" /></Field>
      <Field label="Academic session"><Input value={f.academicSession ?? ''} onChange={set('academicSession')} placeholder="2026-27" /></Field>
      <Field label="Classroom / laboratory"><Input value={f.room ?? ''} onChange={set('room')} placeholder="Lab 02" /></Field>
      <Field label="Student capacity"><Input type="number" value={f.capacity ?? 120} onChange={set('capacity')} /></Field>
      {admin && <Field label="Department"><Select value={typeof f.departmentId === 'object' ? f.departmentId?._id : f.departmentId ?? ''} onChange={set('departmentId')}><option value="">—</option>{depts?.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</Select></Field>}
      {admin && <Field label="Assigned teacher"><Select value={typeof f.teacherId === 'object' ? f.teacherId?._id : f.teacherId ?? ''} onChange={set('teacherId')}><option value="">—</option>{teachers?.items?.map((t: any) => <option key={t._id} value={t._id}>{t.name}</option>)}</Select></Field>}
      <div className="col-span-2 flex justify-end gap-2 pt-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button onClick={save} loading={busy} data-testid="cls-save">Save classroom</Button></div>
    </div>
  );
}

export function StartEndClass({ classroom, onChange }: { classroom: any; onChange: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState<'start' | 'end' | null>(null);
  const [topic, setTopic] = useState('');
  const [remarks, setRemarks] = useState('');
  const active = classroom.activeSession;
  return (
    <>
      {active ? (
        <Button size="sm" variant="danger" onClick={() => setOpen('end')} data-testid="end-class"><StopCircle className="h-4 w-4" /> End Class</Button>
      ) : (
        <Button size="sm" variant="success" onClick={() => setOpen('start')} data-testid="start-class"><PlayCircle className="h-4 w-4" /> Start Class</Button>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open === 'start' ? `Start class — ${classroom.name}` : 'End class'} size="sm"
        footer={<><Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button><Button data-testid="class-confirm" onClick={async () => {
          try {
            if (open === 'start') await api.post(`/classrooms/${classroom._id}/sessions/start`, { topic });
            else await api.post(`/classrooms/sessions/${active._id}/end`, { remarks });
            toast(open === 'start' ? 'Class started' : 'Class ended and recorded');
            setOpen(null); onChange();
          } catch (e: any) { toast(e.message, 'error'); }
        }}>{open === 'start' ? 'Start' : 'End class'}</Button></>}>
        {open === 'start' ? <Field label="Topic taught"><Input value={topic} onChange={(e) => setTopic(e.target.value)} data-testid="class-topic" /></Field> : <Field label="Teacher remarks"><Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>}
      </Modal>
    </>
  );
}

