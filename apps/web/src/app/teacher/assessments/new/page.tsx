'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Library, Shuffle, Trash2, ArrowUp, ArrowDown, Check, Save, Send, Eye, ShieldCheck, Camera, Search } from 'lucide-react';
import { Button, Card, Field, Input, Select, Textarea, Toggle, Modal, Badge, Table, PageHeader, LoadingBlock, useToast, cx } from '@/components/ui';
import { QuestionEditor, emptyQuestion, toPayload, LANGS } from '@/components/QuestionEditor';
import { useApi } from '@/lib/useApi';
import { api, qs } from '@/lib/api';
import { TYPE_LABEL } from '@/lib/format';

const STEPS = ['Basic details', 'Questions & answers', 'Examination settings', 'Security & proctoring', 'Preview & publish'];
const KINDS: [string, string][] = [['QUICK', 'Quick test / after-lecture quiz'], ['DAILY', 'Daily classroom test'], ['WEEKLY', 'Weekly assessment'], ['TOPIC', 'Topic-wise assessment'], ['PRACTICAL', 'Lab practice test'], ['PRACTICE', 'Practice test'], ['CODING', 'Weekly coding challenge'], ['RANDOMIZED', 'Randomized assessment'], ['MID_SEM', 'Mid-semester examination (MST)'], ['END_SEM', 'End-semester examination'], ['INTERNAL', 'Internal / sessional examination'], ['SEMESTER', 'Semester examination'], ['PRACTICAL_EXAM', 'Practical / lab main examination'], ['ONLINE_EXAM', 'Online examination from home'], ['PLACEMENT', 'Placement test'], ['CONTEST', 'Coding contest'], ['ENTRANCE', 'Scholarship / entrance test']];
const EXAM_KINDS = ['MID_SEM', 'END_SEM', 'INTERNAL', 'SEMESTER', 'PRACTICAL_EXAM', 'ONLINE_EXAM', 'PLACEMENT', 'CONTEST', 'ENTRANCE'];
const CAMERA_OFF = { webcamMonitoring: false, headMovementDetection: false, gazeDetection: false, faceMissingDetection: false, multipleFaceDetection: false, backgroundNoiseDetection: false, incidentSnapshots: false, liveWebcam: 'OFF', liveScreenShare: false, requireSEB: false };
const STRICT = { preset: 'STRICT', fullscreenRequired: true, fullscreenExitDetection: true, fullscreenGraceSeconds: 10, autoSubmitOnFullscreenViolation: true, blockClipboard: true, tabSwitchDetection: true, focusMonitoring: true, inactivityDetection: true, inactivityMarkSec: 60, inactivityNotifySec: 120, inactivityFlagSec: 180, webcamMonitoring: false, headMovementDetection: false, gazeDetection: false, faceMissingDetection: false, multipleFaceDetection: false, backgroundNoiseDetection: false, liveWebcam: 'OFF', liveScreenShare: false, incidentSnapshots: false, requireSEB: false, sebConfigKeys: [] as string[], sebBrowserExamKeys: [] as string[] };
const STANDARD = { ...STRICT, preset: 'STANDARD', fullscreenRequired: false, fullscreenExitDetection: false, autoSubmitOnFullscreenViolation: false };

function securityProblems(s: any) {
  const e: string[] = [];
  if (s.autoSubmitOnFullscreenViolation && !s.fullscreenRequired) e.push('Auto-submit after full-screen violation needs Mandatory Full-Screen Mode.');
  if (s.fullscreenExitDetection && !s.fullscreenRequired) e.push('Full-screen exit detection needs Mandatory Full-Screen Mode.');
  if ((s.headMovementDetection || s.gazeDetection || s.faceMissingDetection || s.multipleFaceDetection || s.incidentSnapshots || s.liveWebcam !== 'OFF') && !s.webcamMonitoring) e.push('Camera-based options need Webcam Monitoring ON.');
  return e;
}

function Wizard() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const editId = params.get('id');
  const { data: classes, reload: reloadClasses } = useApi<any[]>('/classrooms');
  const [newGroup, setNewGroup] = useState<any>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [a, setA] = useState<any>({
    title: params.get('quick') ? `Quick Test — ${new Date().toLocaleDateString('en-IN')}` : '',
    description: '', classroomId: params.get('classroomId') ?? '', subject: '', topic: '', kind: params.get('quick') ? 'QUICK' : 'WEEKLY',
    durationMin: 20, startAt: '', endAt: '', passMarks: '', attemptLimit: 1, randomizeQuestions: false, allowedLanguages: ['python', 'c', 'cpp', 'java', 'javascript'], resultMode: 'AFTER_REVIEW', instructions: 'Stay in full-screen mode. Copy-paste is disabled. Your answers are saved automatically.', requireAdmission: false,
    mode: 'ASSESSMENT', expectedStudents: '', oneWayNavigation: false, leaderboard: { enabled: true, anonymise: false, tieBreakByTime: false },
    security: { ...STRICT },
  });
  const [items, setItems] = useState<any[]>([]); // {questionId, marks, title, type, defaultMarks}
  const [loaded, setLoaded] = useState(!editId);
  useEffect(() => {
    if (!editId) return;
    api.get(`/assessments/${editId}`).then((x: any) => {
      const local = (d?: string) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
      setA({ ...x, mode: x.mode ?? 'ASSESSMENT', expectedStudents: x.expectedStudents ?? '', leaderboard: { enabled: true, anonymise: false, tieBreakByTime: false, ...(x.leaderboard ?? {}) }, classroomId: String(x.classroomId), startAt: local(x.startAt), endAt: local(x.endAt), passMarks: x.passMarks ?? '', security: { ...STRICT, ...x.security } });
      setItems(x.questions.map((q: any) => ({ questionId: String(q.questionId), marks: q.marks, title: q.title, type: q.type, dynamic: q.dynamic?.enabled })));
      setLoaded(true);
    });
  }, [editId]);
  useEffect(() => {
    if (!a.subject && a.classroomId && classes) {
      const c = classes.find((x) => x._id === a.classroomId);
      if (c) setA((p: any) => ({ ...p, subject: c.subject }));
    }
  }, [a.classroomId, classes, a.subject]);

  const total = useMemo(() => items.reduce((t, i) => t + Number(i.marks || 0), 0), [items]);
  const sec = a.security;
  const setSec = (patch: any) => setA({ ...a, security: { ...sec, ...patch, preset: patch.preset ?? 'CUSTOM' } });
  const problems = securityProblems(sec);

  const body = () => ({
    title: a.title, description: a.description, classroomId: a.classroomId, subject: a.subject, topic: a.topic, kind: a.kind, durationMin: Number(a.durationMin),
    startAt: a.startAt ? new Date(a.startAt).toISOString() : null, endAt: a.endAt ? new Date(a.endAt).toISOString() : null, passMarks: a.passMarks === '' ? null : Number(a.passMarks),
    attemptLimit: Number(a.attemptLimit), randomizeQuestions: a.randomizeQuestions, allowedLanguages: a.allowedLanguages, resultMode: a.resultMode, instructions: a.instructions, requireAdmission: a.requireAdmission,
    mode: a.mode, expectedStudents: a.expectedStudents === '' ? null : Number(a.expectedStudents), oneWayNavigation: !!a.oneWayNavigation, leaderboard: a.leaderboard,
    security: { ...(a.mode === 'ASSESSMENT' ? { ...sec, ...CAMERA_OFF } : sec), sebConfigKeys: (sec.sebConfigKeys ?? []).filter(Boolean), sebBrowserExamKeys: (sec.sebBrowserExamKeys ?? []).filter(Boolean) },
    items: items.map((i) => ({ questionId: i.questionId, marks: Number(i.marks) })),
  });
  const save = async (publish: boolean, template = false) => {
    setBusy(true);
    try {
      const b = { ...body(), isTemplate: template };
      const saved = editId ? await api.put(`/assessments/${editId}`, b) : await api.post('/assessments', b);
      if (publish) {
        await api.post(`/assessments/${saved._id}/publish`);
        toast('Assessment published — joining code generated');
      } else toast(template ? 'Saved as template' : 'Draft saved');
      router.push(`/teacher/assessments/${saved._id}`);
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    if (step === 0 && (!a.title || !a.classroomId)) return toast('Enter an assessment name and select or create a class', 'error');
    if (step === 1 && !items.length) return toast('Add at least one question', 'error');
    if (step === 3 && problems.length) return toast(problems[0], 'error');
    setStep(step + 1);
  };
  if (!loaded) return <LoadingBlock rows={8} />;

  return (
    <>
      <PageHeader title={editId ? 'Edit assessment' : 'Create assessment'} subtitle="Five steps: details, questions with answers, settings, security, publish." />
      <ol className="mb-6 grid grid-cols-5 gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button onClick={() => i < step && setStep(i)} className={cx('flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium', i === step ? 'border-indigo bg-indigo text-white' : i < step ? 'border-gog/40 bg-gog-soft text-green-900' : 'border-ink-line bg-white text-ink-muted')}>
              <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]', i === step ? 'bg-white text-indigo' : i < step ? 'bg-gog text-white' : 'bg-ink-bg')}>{i < step ? <Check className="h-3 w-3" /> : i + 1}</span>
              <span className="hidden md:inline">{s}</span>
            </button>
          </li>
        ))}
      </ol>
      <Card className="p-6">
        {step === 0 && (
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-semibold text-indigo-navy">1. Academic group</p>
              <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                <Field label="Use an existing class (saved academic group)" required>
                  <Select value={a.classroomId} onChange={(e) => { const c = classes?.find((x) => x._id === e.target.value); setA({ ...a, classroomId: e.target.value, subject: c?.subject ?? '', expectedStudents: a.expectedStudents || c?.studentCount || '' }); }} data-testid="as-classroom">
                    <option value="">Select a saved class…</option>
                    {classes?.filter((c) => !c.archived).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </Select>
                </Field>
                <div className="flex items-end"><Button type="button" variant="outline" onClick={() => setNewGroup({ course: 'B.Tech', branch: '', academicSession: '', academicYear: '', semester: '', section: '', subject: '', room: '', expected: '' })} data-testid="new-group"><Plus className="h-4 w-4" /> Create new class</Button></div>
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">A class is saved once (course, branch, year, semester, section, subject) and reused for every future test. Registered students with matching details are added automatically.</p>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-indigo-navy">2. Examination mode</p>
              <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Examination mode">
                {[['ASSESSMENT', 'Regular Assessment', 'Daily class test, after-lecture quiz, weekly test, lab practice, coding practice. Camera, microphone and Safe Exam Browser stay OFF — no camera permission is asked.'], ['EXAMINATION', 'Main Examination', 'MST, end-semester, internal, practical main exam, online exam from home, placement / contests. The teacher may turn on each camera feature separately.']].map(([k, t, d]) => (
                  <button key={k} type="button" role="radio" aria-checked={a.mode === k} data-testid={`mode-${k}`} onClick={() => setA({ ...a, mode: k, security: k === 'ASSESSMENT' ? { ...sec, ...CAMERA_OFF } : sec })} className={cx('rounded-xl border p-4 text-left transition', a.mode === k ? (k === 'EXAMINATION' ? 'border-[#E02424] bg-red-50/60' : 'border-indigo bg-indigo-soft') : 'border-ink-line hover:border-indigo/40')}>
                    <p className="text-sm font-bold text-indigo-navy">{t}</p><p className="mt-1 text-xs text-ink-muted">{d}</p>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold text-indigo-navy">3. Details</p>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Assessment name" required className="md:col-span-2"><Input value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} data-testid="as-title" /></Field>
                <Field label="Assessment type"><Select value={a.kind} onChange={(e) => { const k = e.target.value; const mode = EXAM_KINDS.includes(k) ? 'EXAMINATION' : 'ASSESSMENT'; setA({ ...a, kind: k, mode, security: mode === 'ASSESSMENT' ? { ...sec, ...CAMERA_OFF } : sec }); }} data-testid="as-kind">{KINDS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
                <Field label="Expected student count" hint="Seats shown in the live room"><Input type="number" min={1} value={a.expectedStudents} onChange={(e) => setA({ ...a, expectedStudents: e.target.value })} data-testid="as-expected" /></Field>
                <Field label="Subject"><Input value={a.subject} onChange={(e) => setA({ ...a, subject: e.target.value })} /></Field>
                <Field label="Topic"><Input value={a.topic ?? ''} onChange={(e) => setA({ ...a, topic: e.target.value })} /></Field>
                <Field label="Description" className="md:col-span-2"><Textarea value={a.description ?? ''} onChange={(e) => setA({ ...a, description: e.target.value })} /></Field>
              </div>
            </div>
          </div>
        )}
        {step === 1 && <QuestionsStep items={items} setItems={setItems} total={total} subject={a.subject} />}
        {step === 2 && (
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Duration (minutes)" required><Input type="number" min={1} value={a.durationMin} onChange={(e) => setA({ ...a, durationMin: e.target.value })} data-testid="as-duration" /></Field>
            <Field label="Start date & time" hint="Empty = start when you click Start"><Input type="datetime-local" value={a.startAt} onChange={(e) => setA({ ...a, startAt: e.target.value })} /></Field>
            <Field label="End date & time" hint="Joining closes and time is capped"><Input type="datetime-local" value={a.endAt} onChange={(e) => setA({ ...a, endAt: e.target.value })} /></Field>
            <Field label="Total marks"><Input value={total} disabled /></Field>
            <Field label="Passing marks"><Input type="number" value={a.passMarks} onChange={(e) => setA({ ...a, passMarks: e.target.value })} /></Field>
            <Field label="Attempt limit"><Input type="number" min={1} max={10} value={a.attemptLimit} onChange={(e) => setA({ ...a, attemptLimit: e.target.value })} /></Field>
            <Field label="Result publishing" className="md:col-span-2">
              <Select value={a.resultMode} onChange={(e) => setA({ ...a, resultMode: e.target.value })} data-testid="as-resultmode">
                <option value="INSTANT">Instant result right after submit</option>
                <option value="AFTER_END">After the exam ends</option>
                <option value="AFTER_REVIEW">After teacher review</option>
              </Select>
            </Field>
            <div className="pt-5"><Toggle checked={a.randomizeQuestions} onChange={(v) => setA({ ...a, randomizeQuestions: v })} label="Randomize question order" /></div>
            <div className="md:col-span-3">
              <p className="mb-2 text-xs font-medium">Allowed programming languages</p>
              <div className="flex flex-wrap gap-2">{LANGS.map((l) => <button key={l} type="button" onClick={() => setA({ ...a, allowedLanguages: a.allowedLanguages.includes(l) ? a.allowedLanguages.filter((x: string) => x !== l) : [...a.allowedLanguages, l] })} className={cx('rounded-full border px-3 py-1 text-xs', a.allowedLanguages.includes(l) ? 'border-indigo bg-indigo text-white' : 'border-ink-line text-ink-muted')}>{l}</button>)}</div>
            </div>
            <div className="md:col-span-3"><Toggle checked={!!a.oneWayNavigation} onChange={(v) => setA({ ...a, oneWayNavigation: v })} label="One question at a time — no going back" description="Makes sharing answers harder. Enforced by the server." /></div>
            <div className="md:col-span-3 rounded-lg border border-ink-line p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Leaderboard</p>
              <Toggle checked={a.leaderboard?.enabled !== false} onChange={(v) => setA({ ...a, leaderboard: { ...a.leaderboard, enabled: v } })} label="Show Top 3 podium and ranking to students after results are published" />
              <Toggle checked={!!a.leaderboard?.anonymise} onChange={(v) => setA({ ...a, leaderboard: { ...a.leaderboard, anonymise: v } })} label="Hide other students' names (anonymised ranking)" />
              <Toggle checked={!!a.leaderboard?.tieBreakByTime} onChange={(v) => setA({ ...a, leaderboard: { ...a.leaderboard, tieBreakByTime: v } })} label="Break ties by less time taken" description="Default: equal marks share the same rank (1, 1, 3). Flags never change rank." />
            </div>
            <div className="md:col-span-3"><Toggle checked={a.requireAdmission} onChange={(v) => setA({ ...a, requireAdmission: v })} label="Teacher must admit each student from the waiting room" /></div>
            <Field label="Instructions for students" className="md:col-span-3"><Textarea value={a.instructions ?? ''} onChange={(e) => setA({ ...a, instructions: e.target.value })} /></Field>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-6">
            <div className="grid gap-3 md:grid-cols-3">
              {[['STANDARD', 'Standard Assessment', 'Copy-paste blocking, tab-switch and inactivity detection. No full-screen lock.'], ['STRICT', 'Strict Proctored Assessment', 'Everything in Standard plus mandatory full screen with the 10-second auto-submit rule.'], ['CUSTOM', 'Custom Security Configuration', 'Turn individual options on or off below.']].map(([k, t, d]) => (
                <button key={k} type="button" data-testid={`preset-${k}`} onClick={() => k === 'STANDARD' ? setA({ ...a, security: { ...STANDARD, requireSEB: sec.requireSEB, sebConfigKeys: sec.sebConfigKeys, sebBrowserExamKeys: sec.sebBrowserExamKeys } }) : k === 'STRICT' ? setA({ ...a, security: { ...STRICT, requireSEB: sec.requireSEB, sebConfigKeys: sec.sebConfigKeys, sebBrowserExamKeys: sec.sebBrowserExamKeys } }) : setSec({ preset: 'CUSTOM' })} className={cx('rounded-xl border p-4 text-left', sec.preset === k ? 'border-indigo bg-indigo-soft' : 'border-ink-line hover:border-indigo/40')}>
                  <p className="text-sm font-semibold text-indigo-navy">{t}</p><p className="mt-1 text-xs text-ink-muted">{d}</p>
                </button>
              ))}
            </div>
            {problems.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{problems.map((p) => <p key={p}>• {p}</p>)}</div>}
            <div className="grid gap-x-10 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Browser security</p>
                <Toggle checked={sec.fullscreenRequired} onChange={(v) => setSec({ fullscreenRequired: v, ...(v ? {} : { fullscreenExitDetection: false, autoSubmitOnFullscreenViolation: false }) })} label="Mandatory Full-Screen Mode" />
                <Toggle checked={sec.fullscreenExitDetection} disabled={!sec.fullscreenRequired} onChange={(v) => setSec({ fullscreenExitDetection: v })} label="Full-Screen Exit Detection" />
                <Toggle checked={sec.autoSubmitOnFullscreenViolation} disabled={!sec.fullscreenRequired} onChange={(v) => setSec({ autoSubmitOnFullscreenViolation: v })} label="Auto Submit After Full-Screen Violation" description="Enforced by the server, not just the browser." />
                <Field label="Full-screen warning countdown (seconds)"><Input type="number" min={3} max={120} value={sec.fullscreenGraceSeconds} onChange={(e) => setSec({ fullscreenGraceSeconds: Number(e.target.value) })} disabled={!sec.fullscreenRequired} /></Field>
                <Toggle checked={sec.blockClipboard} onChange={(v) => setSec({ blockClipboard: v })} label="Block Copy, Cut and Paste" />
                <Toggle checked={sec.tabSwitchDetection} onChange={(v) => setSec({ tabSwitchDetection: v })} label="Tab-Switch Detection" />
                <Toggle checked={sec.focusMonitoring} onChange={(v) => setSec({ focusMonitoring: v })} label="Window Focus Monitoring" />
                <Toggle checked={sec.inactivityDetection} onChange={(v) => setSec({ inactivityDetection: v })} label="Inactivity Detection" description="Never auto-submits or penalises — students may be solving on paper." />
                {sec.inactivityDetection && <div className="grid grid-cols-3 gap-2">
                  <Field label="Mark inactive (s)"><Input type="number" value={sec.inactivityMarkSec} onChange={(e) => setSec({ inactivityMarkSec: Number(e.target.value) })} /></Field>
                  <Field label="Notify teacher (s)"><Input type="number" value={sec.inactivityNotifySec} onChange={(e) => setSec({ inactivityNotifySec: Number(e.target.value) })} /></Field>
                  <Field label="Review flag (s)"><Input type="number" value={sec.inactivityFlagSec} onChange={(e) => setSec({ inactivityFlagSec: Number(e.target.value) })} /></Field>
                </div>}
              </div>
              <div>
                <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted"><Camera className="h-3.5 w-3.5" /> Camera &amp; proctoring settings <Badge tone="blue">Phase 2 · needs on-site validation</Badge></p>
                {a.mode === 'ASSESSMENT' ? (
                  <div className="rounded-lg border border-ink-line bg-ink-bg p-4 text-sm text-ink-muted" data-testid="camera-off-note">
                    Camera, microphone, screen sharing and Safe Exam Browser are <b>OFF</b> for regular assessments, and students are never asked for camera permission.
                    <button type="button" className="ml-1 font-semibold text-indigo underline" onClick={() => setA({ ...a, mode: 'EXAMINATION' })}>Switch to Main Examination</button> to turn on camera features.
                  </div>
                ) : <>
                <Toggle checked={sec.webcamMonitoring} onChange={(v) => setSec({ webcamMonitoring: v, ...(v ? {} : { headMovementDetection: false, gazeDetection: false, faceMissingDetection: false, multipleFaceDetection: false, liveWebcam: 'OFF', incidentSnapshots: false }) })} label="Webcam Monitoring" description="Detection runs on the student's device; only summarised events are sent." />
                <Toggle checked={sec.headMovementDetection} disabled={!sec.webcamMonitoring} onChange={(v) => setSec({ headMovementDetection: v })} label="Head Movement Detection" />
                <Toggle checked={sec.gazeDetection} disabled={!sec.webcamMonitoring} onChange={(v) => setSec({ gazeDetection: v })} label="Eye Gaze Detection (approximate)" />
                <Toggle checked={sec.faceMissingDetection} disabled={!sec.webcamMonitoring} onChange={(v) => setSec({ faceMissingDetection: v })} label="Face Missing Detection" />
                <Toggle checked={sec.multipleFaceDetection} disabled={!sec.webcamMonitoring} onChange={(v) => setSec({ multipleFaceDetection: v })} label="Multiple Face Detection" />
                <Toggle checked={sec.backgroundNoiseDetection} onChange={(v) => setSec({ backgroundNoiseDetection: v })} label="Background Noise Detection" />
                <Field label="Live webcam view for teacher">
                  <Select value={sec.liveWebcam} disabled={!sec.webcamMonitoring} onChange={(e) => setSec({ liveWebcam: e.target.value })}>
                    <option value="OFF">Off</option>
                    <option value="FLAGGED_ONLY">Only for flagged students (saves server cost)</option>
                    <option value="ALWAYS">All students</option>
                  </Select>
                </Field>
                <Toggle checked={sec.liveScreenShare} onChange={(v) => setSec({ liveScreenShare: v })} label="Live Screen Sharing (with student permission)" />
                <Toggle checked={!!sec.incidentSnapshots} disabled={!sec.webcamMonitoring} onChange={(v) => setSec({ incidentSnapshots: v })} label="Incident Snapshots" description="Needs institutional approval and notice to students." />
                <Toggle checked={false} disabled onChange={() => undefined} label="Camera Recording — Next release" description="Not available yet. Recording will need institutional approval and a clear notice to students." /></>}
                {a.mode === 'EXAMINATION' && <>
                <div className="mt-4 rounded-lg border border-ink-line p-3">
                  <Toggle checked={sec.requireSEB} onChange={(v) => setA({ ...a, security: { ...sec, requireSEB: v } })} label="Require Safe Exam Browser (SEB)" description="Independent of the preset. Students must open the exam in SEB." />
                  {sec.requireSEB && <div className="mt-2 space-y-2">
                    <Field label="SEB Config Key(s)" hint="64-char hex from SEB Config Tool → Exam → Config Key. One per line."><Textarea className="font-mono text-xs" value={(sec.sebConfigKeys ?? []).join('\n')} onChange={(e) => setA({ ...a, security: { ...sec, sebConfigKeys: e.target.value.split('\n').map((s) => s.trim()) } })} /></Field>
                    <Field label="Browser Exam Key(s) (optional)"><Textarea className="font-mono text-xs" value={(sec.sebBrowserExamKeys ?? []).join('\n')} onChange={(e) => setA({ ...a, security: { ...sec, sebBrowserExamKeys: e.target.value.split('\n').map((s) => s.trim()) } })} /></Field>
                  </div>}
                </div>
                </>}
              </div>
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              {[['Test', a.title], ['Classroom', classes?.find((c) => c._id === a.classroomId)?.name], ['Questions', items.length], ['Total marks', total], ['Duration', `${a.durationMin} min`], ['Result mode', { INSTANT: 'Instant', AFTER_END: 'After exam ends', AFTER_REVIEW: 'After teacher review' }[a.resultMode as string]], ['Mode', a.mode === 'EXAMINATION' ? 'Main Examination' : 'Regular Assessment'], ['Expected students', a.expectedStudents || '—'], ['Security', sec.preset], ['SEB', sec.requireSEB ? 'Required' : 'Not required'], ['Navigation', a.oneWayNavigation ? 'One way' : 'Free'], ['Leaderboard', a.leaderboard?.enabled === false ? 'Hidden' : a.leaderboard?.anonymise ? 'Anonymised' : 'Shown']].map(([k, v]) => (
                <div key={k as string} className="rounded-lg bg-ink-bg p-3"><p className="text-[11px] text-ink-muted">{k}</p><p className="text-sm font-semibold">{v as any}</p></div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries({ 'Full screen': sec.fullscreenRequired, [`${sec.fullscreenGraceSeconds}s auto-submit`]: sec.autoSubmitOnFullscreenViolation, 'Copy-paste blocked': sec.blockClipboard, 'Tab switch': sec.tabSwitchDetection, Inactivity: sec.inactivityDetection, Webcam: sec.webcamMonitoring, 'Head movement': sec.headMovementDetection }).map(([k, v]) => <Badge key={k} tone={v ? 'green' : 'gray'}><ShieldCheck className="h-3 w-3" /> {k}: {v ? 'On' : 'Off'}</Badge>)}
            </div>
            <Table rows={items} rowKey={(r) => r.questionId} cols={[{ key: 'i', label: '#', render: (r: any) => items.indexOf(r) + 1 }, { key: 'title', label: 'Question' }, { key: 'type', label: 'Type', render: (r: any) => TYPE_LABEL[r.type] }, { key: 'marks', label: 'Marks', align: 'right' }]} />
            <p className="text-xs text-ink-muted">After publishing, a unique joining code and QR code are generated. Use Preview from the assessment page to try it as a student (preview attempts never appear in reports).</p>
          </div>
        )}
      </Card>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
        <div className="flex flex-wrap gap-2">
          {step === 4 ? (
            <>
              <Button variant="outline" loading={busy} onClick={() => save(false, true)}>Save as template</Button>
              <Button variant="secondary" loading={busy} onClick={() => save(false)} data-testid="save-draft"><Save className="h-4 w-4" /> Save draft</Button>
              <Button loading={busy} onClick={() => save(true)} data-testid="publish"><Send className="h-4 w-4" /> Publish now</Button>
            </>
          ) : (
            <Button onClick={next} data-testid="wizard-next">Continue</Button>
          )}
        </div>
      </div>
      <Modal open={!!newGroup} onClose={() => setNewGroup(null)} title="Create new class (saved academic group)" footer={<Button data-testid="new-group-save" onClick={async () => {
        const g = newGroup;
        if (!g.branch || !g.semester || !g.section || !g.subject) return toast('Branch, semester, section and subject are required', 'error');
        try {
          const name = `${g.course} ${g.branch}${g.academicYear ? ` — ${g.academicYear}` : ''} — Section ${g.section}`;
          const c = await api.post('/classrooms', { name, course: g.course, branch: g.branch, academicSession: g.academicSession || undefined, academicYear: g.academicYear || undefined, semester: Number(g.semester), section: g.section, subject: g.subject, room: g.room || undefined, capacity: Math.max(120, Number(g.expected) || 0) });
          await reloadClasses();
          setA((p: any) => ({ ...p, classroomId: c._id, subject: g.subject, expectedStudents: g.expected || p.expectedStudents }));
          toast(`Class saved — ${c.autoMapped ?? 0} registered students added automatically`);
          setNewGroup(null);
        } catch (e: any) { toast(e.message, 'error'); }
      }}>Save class</Button>}>
        {newGroup && <div className="grid gap-3 sm:grid-cols-2">
          {[['course', 'Course', 'B.Tech'], ['branch', 'Branch', 'CSE'], ['academicSession', 'Academic session', '2026-27'], ['academicYear', 'Academic year', 'Third Year'], ['semester', 'Semester', '5'], ['section', 'Section', 'A'], ['subject', 'Subject', 'UI/UX Design'], ['room', 'Classroom / laboratory (optional)', 'Lab 02'], ['expected', 'Expected students', '60']].map(([k, l, ph]) => (
            <Field key={k} label={l}><Input value={newGroup[k]} placeholder={ph} type={['semester', 'expected'].includes(k) ? 'number' : 'text'} onChange={(e) => setNewGroup({ ...newGroup, [k]: e.target.value })} data-testid={`ng-${k}`} /></Field>
          ))}
          <p className="text-[11px] text-ink-muted sm:col-span-2">The class is saved under My Classes and reused next time. Duplicates are not created — an existing class with the same details is reused.</p>
        </div>}
      </Modal>
    </>
  );
}

function QuestionsStep({ items, setItems, total, subject }: { items: any[]; setItems: (x: any[]) => void; total: number; subject?: string }) {
  const toast = useToast();
  const [bankOpen, setBankOpen] = useState(false);
  const [spot, setSpot] = useState<any>(null);
  const [saveToBank, setSaveToBank] = useState(true);
  const [rand, setRand] = useState<any>(null);
  const [q, setQ] = useState('');
  const [includeOld, setIncludeOld] = useState(false);
  const { data: bank, loading } = useApi<any>(bankOpen ? `/questions${qs({ q, scope: 'all', limit: 50, includeUnsaved: includeOld ? 'true' : '' })}` : null, [bankOpen]);
  const add = (q: any) => { if (items.some((i) => i.questionId === q._id)) return; setItems([...items, { questionId: q._id, marks: q.marks, title: q.title, type: q.type, dynamic: q.dynamic?.enabled }]); };
  const move = (i: number, d: number) => { const n = [...items]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); setItems(n); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { setSpot({ ...emptyQuestion(), subject: subject ?? '' }); setSaveToBank(true); }} data-testid="add-spot"><Plus className="h-4 w-4" /> Type a new question (on the spot)</Button>
        <Button variant="secondary" onClick={() => setBankOpen(true)} data-testid="add-from-bank"><Library className="h-4 w-4" /> Add from Question Bank / old questions</Button>
        <Button variant="outline" onClick={() => setRand({ count: 5, subject: subject ?? '', topics: '', difficulty: [] })}><Shuffle className="h-4 w-4" /> Random pick</Button>
        <span className="ml-auto self-center text-sm text-ink-muted">{items.length} questions · <b className="text-ink">{total} marks</b></span>
      </div>
      {items.length === 0 ? <p className="rounded-lg border border-dashed border-ink-line p-8 text-center text-sm text-ink-muted">No questions yet. Every question includes its correct answer.</p> : (
        <div className="divide-y divide-ink-line rounded-lg border border-ink-line" data-testid="wizard-items">
          {items.map((it, i) => (
            <div key={it.questionId} className="flex items-center gap-3 px-3 py-2">
              <span className="w-6 text-sm font-semibold text-ink-muted">{i + 1}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm">{it.title}</p><p className="text-[11px] text-ink-muted">{TYPE_LABEL[it.type]}{it.dynamic && ' · different numbers per student'}</p></div>
              <Input type="number" className="w-20" value={it.marks} aria-label="Marks" onChange={(e) => { const n = [...items]; n[i] = { ...it, marks: e.target.value }; setItems(n); }} />
              <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="p-1 text-ink-muted disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="p-1 text-ink-muted disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              <button aria-label="Remove" onClick={() => setItems(items.filter((_, j) => j !== i))} className="p-1 text-ink-muted hover:text-bad"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!spot} onClose={() => setSpot(null)} title="New question" size="xl" footer={<>
        <label className="mr-auto flex items-center gap-2 text-sm"><input type="checkbox" checked={saveToBank} onChange={(e) => setSaveToBank(e.target.checked)} data-testid="save-to-bank" /> Also save to my Question Bank</label>
        <Button variant="outline" onClick={() => setSpot(null)}>Cancel</Button>
        <Button data-testid="spot-add" onClick={async () => { try { const r = await api.post('/questions', { ...toPayload(spot), source: 'ON_THE_SPOT', savedToBank: saveToBank }); add(r); setSpot(null); toast('Question added'); } catch (e: any) { toast(e.message, 'error'); } }}>Add to test</Button>
      </>}>
        {spot && <QuestionEditor value={spot} onChange={setSpot} />}
      </Modal>
      <Modal open={bankOpen} onClose={() => setBankOpen(false)} title="Select questions" size="xl" footer={<Button onClick={() => setBankOpen(false)}>Done</Button>}>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" /><Input className="pl-9" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={includeOld} onChange={(e) => setIncludeOld(e.target.checked)} /> Include unsaved on-the-spot questions</label>
        </div>
        {loading || !bank ? <LoadingBlock /> : (
          <Table compact rows={bank.items} testId="bank-picker" cols={[
            { key: 'title', label: 'Question', render: (r: any) => <span className="line-clamp-2">{r.title}</span> },
            { key: 'type', label: 'Type', render: (r: any) => TYPE_LABEL[r.type] }, { key: 'topic', label: 'Topic' }, { key: 'marks', label: 'Marks', align: 'right' },
            { key: 'a', label: '', render: (r: any) => items.some((i) => i.questionId === r._id) ? <Badge tone="green">Added</Badge> : <Button size="sm" onClick={() => add(r)}>Add</Button> },
          ]} />
        )}
      </Modal>
      <Modal open={!!rand} onClose={() => setRand(null)} title="Randomized selection" footer={<Button onClick={async () => { try { const r = await api.post('/assessments/random-pick', { count: Number(rand.count), subject: rand.subject || undefined, topics: rand.topics ? rand.topics.split(',').map((s: string) => s.trim()) : undefined, difficulty: rand.difficulty.length ? rand.difficulty : undefined, excludeIds: items.map((i) => i.questionId) }); const n = [...items, ...r.picked.map((q: any) => ({ questionId: q._id, marks: q.marks, title: q.title, type: q.type }))]; setItems(n); toast(`Picked ${r.picked.length} of ${r.available} matching`); setRand(null); } catch (e: any) { toast(e.message, 'error'); } }}>Pick questions</Button>}>
        {rand && <div className="grid gap-3">
          <Field label="Number of questions"><Input type="number" value={rand.count} onChange={(e) => setRand({ ...rand, count: e.target.value })} /></Field>
          <Field label="Subject"><Input value={rand.subject} onChange={(e) => setRand({ ...rand, subject: e.target.value })} /></Field>
          <Field label="Topics (comma separated)"><Input value={rand.topics} onChange={(e) => setRand({ ...rand, topics: e.target.value })} /></Field>
          <div className="flex gap-3 text-sm">{['EASY', 'MEDIUM', 'HARD'].map((d) => <label key={d} className="flex items-center gap-1"><input type="checkbox" checked={rand.difficulty.includes(d)} onChange={(e) => setRand({ ...rand, difficulty: e.target.checked ? [...rand.difficulty, d] : rand.difficulty.filter((x: string) => x !== d) })} />{d}</label>)}</div>
        </div>}
      </Modal>
    </div>
  );
}

export default function Page() {
  return <Suspense><Wizard /></Suspense>;
}
