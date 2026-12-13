'use client';
/* eslint-disable @next/next/no-img-element */
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Wifi, WifiOff, Camera, Clock, ChevronLeft, ChevronRight, Flag, Eraser, Send, Maximize, ShieldAlert, CheckCircle2, XCircle, AlertTriangle, Loader2, Play, Megaphone,
  Monitor, Mic, Globe, Lock, Info, Terminal, ChevronDown, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { BrandLogos } from '@/components/Brand';
import { Button, Badge, Modal, Select, Textarea, Input, LoadingBlock, cx, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuth } from '@/lib/auth';
import { clock, TYPE_LABEL } from '@/lib/format';
import { CameraProctor, NoiseMonitor } from '@/lib/proctor';
import { MediaPublisher } from '@/components/LiveMedia';
import { ExamWatermark } from '@/components/ExamWatermark';
import { ThemeToggle } from '@/components/ThemeToggle';

const CodeEditor = dynamic(() => import('@/components/CodeEditor'), { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-lg bg-gray-100" /> });

const RUNNING = ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'];
const CODE = ['CODING', 'DEBUGGING', 'CODE_COMPLETION'];
type Check = 'PASSED' | 'FAILED' | 'ACTION_REQUIRED' | 'NOT_REQUIRED' | 'PENDING';

export default function ExamPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const { me, loading: authLoading } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [st, setSt] = useState<any>(null);
  const [err, setErr] = useState<string>('');
  const skew = useRef(0);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(true);
  const [announce, setAnnounce] = useState<{ message: string; kind: 'announce' | 'warning' } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/exam/attempts/${attemptId}`);
      skew.current = new Date(r.serverNow).getTime() - Date.now();
      setSt(r);
    } catch (e: any) { setErr(e.message); }
  }, [attemptId]);

  useEffect(() => { if (!authLoading && !me) router.replace(`/login?next=/exam/${attemptId}`); }, [authLoading, me, router, attemptId]);
  useEffect(() => { if (me) load(); }, [me, load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + skew.current), 250); return () => clearInterval(t); }, []);

  // Real-time channel
  useEffect(() => {
    if (!me) return;
    const s = getSocket();
    const join = () => s.emit('join_attempt', attemptId, (r: any) => { if (r?.serverNow) skew.current = r.serverNow - Date.now(); });
    join();
    s.on('connect', () => { setOnline(true); join(); load(); });
    s.on('disconnect', () => setOnline(false));
    const reload = () => load();
    const ev: Record<string, (p: any) => void> = {
      examination_started: reload, examination_paused: (p) => { setAnnounce({ message: p?.message || 'The teacher has paused the examination. Please wait.', kind: 'announce' }); load(); }, examination_resumed: reload,
      examination_ended: reload, examination_submitted: reload, examination_locked: reload, examination_unlocked: reload, examination_reopened: reload, admitted: reload, removed: reload, system_check_exception: reload, camera_exempt: reload,
      deadline_changed: (p) => { if (p?.message) toast(p.message, 'info'); load(); },
      teacher_announcement: (p) => setAnnounce({ message: p.message, kind: 'announce' }),
      warning_sent: (p) => setAnnounce({ message: p.message, kind: 'warning' }),
    };
    Object.entries(ev).forEach(([k, f]) => s.on(k, f));
    const hb = setInterval(() => s.emit('heartbeat', { lastActivityAt: Date.now() }), 10000);
    return () => { Object.entries(ev).forEach(([k, f]) => s.off(k, f)); clearInterval(hb); };
  }, [me, attemptId, load, toast]);

  if (err) return <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center"><BrandLogos /><p className="text-bad">{err}</p><Button variant="outline" onClick={() => router.push('/student')}>Back to dashboard</Button></div>;
  if (!st) return <div className="p-10"><LoadingBlock rows={6} /></div>;
  const status = st.attempt.status;

  return (
    <>
      {['WAITING', 'READY'].includes(status) && <WaitingRoom st={st} reload={load} online={online} />}
      {RUNNING.includes(status) && <ExamRunner st={st} reload={load} now={now} online={online} setSt={setSt} />}
      {['SUBMITTED', 'AUTO_SUBMITTED', 'REMOVED'].includes(status) && <Submitted st={st} />}
      <Modal open={!!announce} onClose={() => setAnnounce(null)} title={announce?.kind === 'warning' ? 'Warning from your teacher' : 'Announcement'} size="sm" footer={<Button onClick={() => setAnnounce(null)} data-testid="ack-announce">OK</Button>}>
        <p className={cx('flex items-start gap-2 text-sm', announce?.kind === 'warning' && 'text-bad')} data-testid="announce-msg">{announce?.kind === 'warning' ? <AlertTriangle className="mt-0.5 h-4 w-4" /> : <Megaphone className="mt-0.5 h-4 w-4 text-indigo" />}{announce?.message}</p>
      </Modal>
    </>
  );
}

/* ================================================================== */
/* Waiting room + system check                                         */
/* ================================================================== */
function WaitingRoom({ st, reload, online }: { st: any; reload: () => void; online: boolean }) {
  const as = st.assessment;
  const sec = as.security ?? {};
  const a = st.attempt;
  const toast = useToast();
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [msg, setMsg] = useState('');
  const camStream = useRef<MediaStream | null>(null);

  const runChecks = async () => {
    setRunning(true);
    const c: Record<string, Check> = {};
    const set = (k: string, v: Check) => { c[k] = v; setChecks({ ...c }); };
    set('browser', typeof window.fetch === 'function' && 'WebSocket' in window && typeof Promise !== 'undefined' ? 'PASSED' : 'FAILED');
    try { const r = await fetch('/api/health', { cache: 'no-store' }); set('connectivity', r.ok ? 'PASSED' : 'FAILED'); } catch { set('connectivity', 'FAILED'); }
    set('fullscreen', sec.fullscreenRequired ? (document.fullscreenEnabled ? 'PASSED' : 'FAILED') : 'NOT_REQUIRED');
    const needCam = sec.webcamMonitoring && !st.attempt.accommodations?.cameraExempt;
    if (needCam) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
        camStream.current = s;
        set('camera', 'PASSED');
        const p = new CameraProctor(s, () => null);
        try { await p.start(); await new Promise((r) => setTimeout(r, 800)); set('face', (await p.faceVisible()) ? 'PASSED' : 'ACTION_REQUIRED'); set('lighting', p.brightness() > 40 ? 'PASSED' : 'ACTION_REQUIRED'); }
        catch { set('face', 'FAILED'); }
        finally { cancelAnimationFrame((p as any).raf); }
      } catch { set('camera', 'FAILED'); }
    } else { set('camera', 'NOT_REQUIRED'); set('face', 'NOT_REQUIRED'); }
    if (sec.backgroundNoiseDetection) {
      try { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); m.getTracks().forEach((t) => t.stop()); set('microphone', 'PASSED'); } catch { set('microphone', 'FAILED'); }
    } else set('microphone', 'NOT_REQUIRED');
    if (sec.liveScreenShare) set('screenShare', 'getDisplayMedia' in navigator.mediaDevices ? 'ACTION_REQUIRED' : 'FAILED'); else set('screenShare', 'NOT_REQUIRED');
    set('seb', sec.requireSEB ? 'PENDING' : 'NOT_REQUIRED');
    // screen share permission is requested when the exam starts (browser requires a click)
    const payload = { ...c, ...(sec.liveScreenShare && c.screenShare === 'ACTION_REQUIRED' ? { screenShare: 'PASSED' as Check } : {}) };
    try {
      const r = await api.post(`/exam/attempts/${a.id}/system-check`, { checks: payload, userAgent: navigator.userAgent });
      if (sec.requireSEB) set('seb', r.failed.includes('seb') ? 'FAILED' : 'PASSED');
      if (!r.passed) setMsg(`Some checks need attention: ${r.failed.join(', ')}. Fix them and run again, or ask your teacher for an exception.`);
      else setMsg('');
      reload();
    } catch (e: any) { toast(e.message, 'error'); }
    setRunning(false);
    camStream.current?.getTracks().forEach((t) => t.stop());
  };
  useEffect(() => { if (!a.systemCheck?.passed) runChecks(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const start = async () => {
    setStarting(true);
    setMsg('');
    try {
      if (sec.fullscreenRequired && !document.fullscreenElement) await document.documentElement.requestFullscreen();
      await api.post(`/exam/attempts/${a.id}/start`);
      if (sec.fullscreenRequired) await api.post(`/exam/attempts/${a.id}/fullscreen`, { state: 'entered' });
      sessionStorage.setItem(`exam-started-${a.id}`, '1');
      reload();
    } catch (e: any) {
      setMsg(e instanceof ApiError ? e.message : 'Full-screen permission is required. Click “Enter Full Screen & Start” again.');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => null);
    } finally { setStarting(false); }
  };
  const examLive = as.status === 'LIVE' || (as.startAt && new Date(as.startAt) <= new Date() && ['PUBLISHED', 'SCHEDULED'].includes(as.status));
  const ready = a.systemCheck?.passed && a.admitted;
  const LABELS: [string, string, any][] = [['browser', 'Browser compatibility', Globe], ['connectivity', 'Internet connectivity', Wifi], ['fullscreen', 'Full-screen mode', Maximize], ['camera', 'Camera availability & permission', Camera], ['face', 'Face visibility', Camera], ['lighting', 'Lighting quality', Camera], ['microphone', 'Microphone permission', Mic], ['screenShare', 'Screen-sharing permission', Monitor], ['seb', 'Safe Exam Browser', Lock]];
  const icon = (v?: Check) => v === 'PASSED' ? <CheckCircle2 className="h-4 w-4 text-gog" /> : v === 'FAILED' ? <XCircle className="h-4 w-4 text-bad" /> : v === 'ACTION_REQUIRED' ? <AlertTriangle className="h-4 w-4 text-warn" /> : v === 'NOT_REQUIRED' ? <span className="text-[11px] text-ink-muted">Not required</span> : <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />;
  return (
    <div className="min-h-screen bg-ink-bg">
      <header className="flex items-center justify-between border-b border-ink-line bg-white px-6 py-3"><BrandLogos size="sm" /><span className="flex items-center gap-2 text-xs">{online ? <><Wifi className="h-4 w-4 text-gog" /> Connected</> : <><WifiOff className="h-4 w-4 text-bad" /> Reconnecting…</>}</span></header>
      <main className="mx-auto grid max-w-6xl gap-6 p-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-xl border border-ink-line bg-white p-6">
          <Badge tone="indigo">Waiting room</Badge>
          <h1 className="mt-2 text-2xl font-semibold text-indigo-navy" data-testid="wr-title">{as.title}</h1>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {[['Teacher', as.teacher], ['Classroom', as.classroom], ['Subject', as.subject], ['Duration', `${as.durationMin} minutes`], ['Total questions', as.totalQuestions], ['Total marks', as.totalMarks]].map(([k, v]) => <div key={k as string} className="rounded-lg bg-ink-bg p-3"><dt className="text-[11px] text-ink-muted">{k}</dt><dd className="font-medium">{v as any}</dd></div>)}
          </dl>
          {as.instructions && <><h2 className="mt-6 text-sm font-semibold">Instructions</h2><p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{as.instructions}</p></>}
          <h2 className="mt-6 text-sm font-semibold">Examination rules & what is monitored</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-muted">
            {sec.fullscreenRequired && <li>• The exam runs in <b>full-screen mode</b>. If you leave full screen, the paper locks{sec.autoSubmitOnFullscreenViolation ? <> and is <b>automatically submitted after {sec.fullscreenGraceSeconds} seconds</b> unless you return</> : ''}.</li>}
            {sec.blockClipboard && <li>• Copy, cut and paste are disabled; attempts are recorded.</li>}
            {sec.tabSwitchDetection && <li>• Switching tabs or leaving the page is recorded and reported to your teacher.</li>}
            {sec.inactivityDetection && <li>• Long inactivity is noted for review (it never submits or penalises your exam).</li>}
            <li>• Camera: {sec.webcamMonitoring ? 'ON — face detection runs on your device; video is not recorded.' : 'not used.'}</li>
            <li>• Microphone: {sec.backgroundNoiseDetection ? 'ON — only noise level is measured; nothing is recorded.' : 'not used.'}</li>
            <li>• Screen sharing: {sec.liveScreenShare ? 'ON — requested with your permission.' : 'not used.'}</li>
            <li>• Monitoring stops automatically when the exam ends. Flags are reviewed by your teacher; marks are never cut automatically.</li>
          </ul>
        </section>
        <section className="space-y-4">
          <div className="rounded-xl border border-ink-line bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">System verification</h2><Button size="sm" variant="outline" loading={running} onClick={runChecks} data-testid="run-checks">Run again</Button></div>
            <ul className="mt-3 divide-y divide-ink-line" data-testid="checks">
              {LABELS.map(([k, l, I]) => <li key={k} className="flex items-center justify-between py-2 text-sm"><span className="flex items-center gap-2"><I className="h-4 w-4 text-ink-muted" />{l}</span>{icon(checks[k] ?? (a.systemCheck?.details?.[k] as Check))}</li>)}
            </ul>
            {a.systemCheck?.exception && <p className="mt-2 rounded bg-blue-50 p-2 text-xs text-blue-800">Teacher-approved exception: {a.systemCheck.exception}</p>}
            <details className="mt-3 text-xs text-ink-muted"><summary className="cursor-pointer">Troubleshooting</summary><ul className="mt-2 list-disc space-y-1 pl-4"><li>Camera blocked: click the camera icon in the address bar → Allow, then Run again.</li><li>Full screen: use Chrome, Edge or Firefox on a laptop/desktop.</li><li>Poor lighting: face a window or lamp; avoid bright light behind you.</li><li>Connection issues: switch to a stable Wi-Fi; your answers are saved automatically.</li><li>Safe Exam Browser: open the .seb file shared by your teacher.</li></ul></details>
          </div>
          <div className="rounded-xl border border-ink-line bg-white p-5 text-center">
            {!a.admitted ? <p className="text-sm text-ink-muted"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Waiting for your teacher to admit you…</p>
              : !a.systemCheck?.passed ? <p className="text-sm text-warn">Complete the system check to continue.</p>
              : !examLive ? <p className="text-sm text-ink-muted" data-testid="waiting-teacher"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Ready — waiting for the teacher to start the examination…</p>
              : as.status === 'PAUSED' ? <p className="text-sm text-warn">The examination is paused.</p>
              : <Button size="lg" className="w-full" loading={starting} onClick={start} data-testid="start-exam-btn"><Play className="h-4 w-4" /> {sec.fullscreenRequired ? 'Enter Full Screen & Start' : 'Start Examination'}</Button>}
            {msg && <p className="mt-3 text-sm text-bad" role="alert">{msg}</p>}
            <p className="mt-3 text-[11px] text-ink-muted">Status: <b>{ready ? 'Ready' : 'Not ready'}</b></p>
          </div>
        </section>
      </main>
    </div>
  );
}

/* ================================================================== */
/* Examination runner                                                  */
/* ================================================================== */
function ExamRunner({ st, reload, now, online, setSt }: { st: any; reload: () => void; now: number; online: boolean; setSt: (x: any) => void }) {
  const toast = useToast();
  const { me } = useAuth();
  const a = st.attempt;
  const as = st.assessment;
  const sec = as.security ?? {};
  const order: number[] = a.order?.length ? a.order : st.questions.map((_: any, i: number) => i);
  const [cur, setCur] = useState<number>(a.currentQuestion ?? order[0]);
  const [answers, setAnswers] = useState<Record<number, any>>(() => Object.fromEntries(st.answers.map((x: any) => [x.qIndex, { value: x.value, markedForReview: x.markedForReview, savedAt: x.savedAt }])));
  const [saving, setSaving] = useState<Record<number, 'saving' | 'saved' | 'error'>>({});
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [clipWarn, setClipWarn] = useState(false);
  const [cam, setCam] = useState<{ status: string; head?: string; gaze?: string }>({ status: sec.webcamMonitoring ? 'LOADING' : 'OFF' });
  const timers = useRef<Record<number, any>>({});
  const pending = useRef<Record<number, any>>({});
  const queue = useRef<any[]>([]);
  const lastClip = useRef(0);
  const locked = a.status !== 'IN_PROGRESS' || as.status === 'PAUSED';
  const fsLocked = a.status === 'SECURITY_LOCKED';
  const deadline = a.deadlineAt ? new Date(a.deadlineAt).getTime() : 0;
  const remaining = deadline - now;
  const q = st.questions[cur];

  /* ---------- event reporting (batched) ---------- */
  const flush = useCallback(async () => {
    if (!queue.current.length) return;
    const events = queue.current.splice(0, 30);
    try { await api.post(`/exam/attempts/${a.id}/events`, { events }); } catch { queue.current.unshift(...events); }
  }, [a.id]);
  const report = useCallback((e: any) => { queue.current.push(e); flush(); }, [flush]);
  useEffect(() => { const t = setInterval(flush, 5000); return () => clearInterval(t); }, [flush]);

  /* ---------- autosave with retry & local backup ---------- */
  const save = useCallback(async (qIndex: number, body: any) => {
    setSaving((s) => ({ ...s, [qIndex]: 'saving' }));
    try { localStorage.setItem(`exam-${a.id}-q${qIndex}`, JSON.stringify(body)); } catch { /* storage may be unavailable */ }
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const r = await api.post(`/exam/attempts/${a.id}/answers`, { qIndex, ...body });
        setSaving((s) => ({ ...s, [qIndex]: 'saved' }));
        setLastSaved(r.savedAt);
        return;
      } catch (e: any) {
        if (e instanceof ApiError && [409, 423].includes(e.status)) { setSaving((s) => ({ ...s, [qIndex]: 'error' })); reload(); return; }
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    setSaving((s) => ({ ...s, [qIndex]: 'error' }));
  }, [a.id, reload]);
  const setAnswer = (qIndex: number, value: any) => {
    if (locked) return;
    setAnswers((x) => ({ ...x, [qIndex]: { ...x[qIndex], value } }));
    pending.current[qIndex] = { value };
    clearTimeout(timers.current[qIndex]);
    timers.current[qIndex] = setTimeout(() => { const b = pending.current[qIndex]; delete pending.current[qIndex]; save(qIndex, b); }, 700);
  };
  const flushAnswers = async () => {
    await Promise.all(Object.entries(pending.current).map(([k, b]) => { clearTimeout(timers.current[Number(k)]); delete pending.current[Number(k)]; return save(Number(k), b); }));
  };
  const go = async (qi: number) => {
    if (locked || qi === cur) return;
    setCur(qi); // switch immediately; pending answers are saved in the background (keyed by question)
    flushAnswers();
    api.post(`/exam/attempts/${a.id}/navigate`, { qIndex: qi }).catch(() => null);
  };
  const pos = order.indexOf(cur);

  /* ---------- full-screen enforcement ---------- */
  useEffect(() => {
    if (!sec.fullscreenRequired) return;
    const onChange = async () => {
      if (!document.fullscreenElement) {
        const r = await api.post(`/exam/attempts/${a.id}/fullscreen`, { state: 'exited' }).catch(() => null);
        if (r?.locked) setSt((p: any) => ({ ...p, attempt: { ...p.attempt, status: 'SECURITY_LOCKED', fullscreen: { ...p.attempt.fullscreen, violationActive: true, deadlineAt: r.deadlineAt } } }));
      } else {
        const r = await api.post(`/exam/attempts/${a.id}/fullscreen`, { state: 'restored' }).catch(() => null);
        if (r?.status === 'AUTO_SUBMITTED') reload();
        else if (r?.restored) setSt((p: any) => ({ ...p, attempt: { ...p.attempt, status: 'IN_PROGRESS', fullscreen: { ...p.attempt.fullscreen, violationActive: false, deadlineAt: null } } }));
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    // if the page was reloaded outside full screen while the exam runs, report it
    if (!document.fullscreenElement && a.status === 'IN_PROGRESS') onChange();
    return () => document.removeEventListener('fullscreenchange', onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id, sec.fullscreenRequired]);
  const fsDeadline = a.fullscreen?.deadlineAt ? new Date(a.fullscreen.deadlineAt).getTime() : 0;
  const fsLeft = fsDeadline ? Math.max(0, fsDeadline - now) : 0;
  useEffect(() => { if (fsLocked && fsDeadline && fsLeft <= 0) { const t = setTimeout(reload, 1800); return () => clearTimeout(t); } }, [fsLocked, fsDeadline, fsLeft, reload]);

  /* ---------- clipboard restriction ---------- */
  const blockClip = useCallback((action: string, target = 'answer') => {
    setClipWarn(true);
    if (Date.now() - lastClip.current > 1500) { lastClip.current = Date.now(); report({ type: 'CLIPBOARD', meta: { action, target } }); }
  }, [report]);
  useEffect(() => {
    if (!sec.blockClipboard) return;
    const stop = (action: string) => (e: Event) => { e.preventDefault(); e.stopPropagation(); blockClip(action, (e.target as HTMLElement)?.closest('.monaco-editor') ? 'code editor' : 'answer'); };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'C', 'V', 'X', 'Insert'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); blockClip({ c: 'copy', v: 'paste', x: 'cut' }[e.key.toLowerCase()] ?? 'paste'); } if (e.shiftKey && e.key === 'Insert') { e.preventDefault(); blockClip('paste'); } };
    const handlers: [string, any][] = [['copy', stop('copy')], ['cut', stop('cut')], ['paste', stop('paste')], ['drop', stop('drop')], ['contextmenu', stop('right-click')], ['keydown', key]];
    handlers.forEach(([n, h]) => document.addEventListener(n, h, true));
    const beforeInput = (e: InputEvent) => { if (['insertFromPaste', 'insertFromDrop', 'insertFromPasteAsQuotation'].includes(e.inputType)) { e.preventDefault(); blockClip('paste'); } };
    document.addEventListener('beforeinput', beforeInput as any, true);
    return () => { handlers.forEach(([n, h]) => document.removeEventListener(n, h, true)); document.removeEventListener('beforeinput', beforeInput as any, true); };
  }, [sec.blockClipboard, blockClip]);

  /* ---------- tab switch / focus ---------- */
  useEffect(() => {
    let hiddenAt = 0, blurAt = 0, blurTimer: any;
    const vis = () => {
      if (document.hidden) { hiddenAt = Date.now(); clearTimeout(blurTimer); blurAt = 0; }
      else if (hiddenAt) { if (sec.tabSwitchDetection) report({ type: 'TAB_SWITCH', durationSec: Math.round((Date.now() - hiddenAt) / 1000) }); hiddenAt = 0; }
    };
    const blur = () => { blurAt = Date.now(); blurTimer = setTimeout(() => { /* blur without hide → window focus loss */ }, 400); };
    const focus = () => { if (blurAt && !hiddenAt && sec.focusMonitoring) { const d = (Date.now() - blurAt) / 1000; if (d >= 1) report({ type: 'FOCUS_LOSS', durationSec: Math.round(d) }); } blurAt = 0; };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('blur', blur); window.removeEventListener('focus', focus); };
  }, [sec.tabSwitchDetection, sec.focusMonitoring, report]);

  /* ---------- inactivity (timestamps only — no keystrokes recorded) ---------- */
  useEffect(() => {
    if (!sec.inactivityDetection) return;
    let last = Date.now(), level = 0;
    const act = () => { if (level > 0) report({ type: 'ACTIVITY_RESUMED' }); level = 0; last = Date.now(); };
    let mm = 0;
    const move = () => { if (Date.now() - mm > 1000) { mm = Date.now(); act(); } };
    ['keydown', 'mousedown', 'wheel', 'touchstart'].forEach((e) => window.addEventListener(e, act, true));
    window.addEventListener('mousemove', move, true);
    const t = setInterval(() => {
      if (document.hidden) return;
      const idle = (Date.now() - last) / 1000;
      const th = [sec.inactivityMarkSec ?? 60, sec.inactivityNotifySec ?? 120, sec.inactivityFlagSec ?? 180];
      const names = ['mark', 'notify', 'flag'];
      for (let i = level; i < 3; i++) if (idle >= th[i]) { report({ type: 'INACTIVITY', meta: { level: names[i], idleSec: Math.round(idle) } }); level = i + 1; }
    }, 2000);
    return () => { ['keydown', 'mousedown', 'wheel', 'touchstart'].forEach((e) => window.removeEventListener(e, act, true)); window.removeEventListener('mousemove', move, true); clearInterval(t); };
  }, [sec, report]);

  /* ---------- reload detection ---------- */
  useEffect(() => {
    const k = `exam-loaded-${a.id}`;
    if (sessionStorage.getItem(k)) report({ type: 'PAGE_RELOAD' });
    sessionStorage.setItem(k, '1');
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [a.id, report]);

  /* ---------- Phase 2: camera, audio, screen & live view ---------- */
  useEffect(() => {
    if (st.attempt.isPreview) return;
    let proctor: CameraProctor | null = null, noise: NoiseMonitor | null = null, screen: MediaStream | null = null, camStream: MediaStream | null = null;
    const pub = new MediaPublisher(a.id);
    const s = getSocket();
    (async () => {
      if (sec.webcamMonitoring && !a.accommodations?.cameraExempt) {
        try {
          camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
          proctor = new CameraProctor(camStream.clone(), report, { head: !!sec.headMovementDetection, gaze: !!sec.gazeDetection, faceMissing: !!sec.faceMissingDetection, multiFace: !!sec.multipleFaceDetection, observeSec: 3, flagSec: 5, faceMissingSec: 5, cooldownSec: 8, yawDeg: 22, pitchDeg: 18, gazeRatio: 0.28 });
          proctor.onStatus = (status, head, gaze) => setCam({ status, head, gaze });
          await proctor.start().catch((e) => { setCam({ status: 'ERROR' }); report({ type: 'CAMERA', meta: { status: 'DETECTION_UNAVAILABLE', error: String(e.message).slice(0, 120) } }); });
          if (sec.liveWebcam === 'ALWAYS') await pub.publish('camera', camStream).catch(() => null);
        } catch { setCam({ status: 'BLOCKED' }); report({ type: 'CAMERA', meta: { status: 'BLOCKED' } }); }
      }
      if (sec.backgroundNoiseDetection) {
        try { noise = new NoiseMonitor(await navigator.mediaDevices.getUserMedia({ audio: true }), report); noise.start(); } catch { report({ type: 'AUDIO', meta: { kind: 'microphone_permission_removed', flag: true } }); }
      }
      if (sec.liveScreenShare) {
        try {
          screen = await (navigator.mediaDevices as any).getDisplayMedia({ video: { displaySurface: 'monitor' } });
          screen!.getVideoTracks()[0].addEventListener('ended', () => report({ type: 'SCREEN_SHARE_STOPPED' }));
          await pub.publish('screen', screen!).catch(() => null);
        } catch { report({ type: 'SCREEN_SHARE_STOPPED', meta: { reason: 'permission denied' } }); }
      }
    })();
    const onReq = () => camStream && pub.publish('camera', camStream).catch(() => null);
    s.on('camera_request', onReq);
    return () => { s.off('camera_request', onReq); proctor?.stop(); noise?.stop(); screen?.getTracks().forEach((t) => t.stop()); camStream?.getTracks().forEach((t) => t.stop()); pub.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id]);

  /* ---------- submit ---------- */
  const submit = async () => {
    await flushAnswers();
    await flush();
    try { await api.post(`/exam/attempts/${a.id}/submit`); if (document.fullscreenElement) await document.exitFullscreen().catch(() => null); reload(); }
    catch (e: any) { toast(e.message, 'error'); }
  };
  const isAnswered = (i: number) => { const v = answers[i]?.value; return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.every((x) => !x)) && !(typeof v === 'object' && !Array.isArray(v) && !v.source?.trim()); };
  const counts = { answered: order.filter(isAnswered).length, review: order.filter((i) => answers[i]?.markedForReview).length };

  return (
    <div className={cx('flex h-screen flex-col bg-ink-bg', sec.blockClipboard && 'exam-protected')}>
      <ExamWatermark name={me?.name ?? 'Student'} roll={me?.student?.rollNumber} enrollment={me?.student?.enrollmentNumber} onTamper={(how) => report({ type: 'WATERMARK_TAMPER', meta: { how } })} />
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-line bg-white px-4 py-2">
        <div className="flex items-center gap-4"><BrandLogos size="xs" /><div className="hidden md:block"><p className="text-sm font-semibold text-indigo-navy">{as.title}</p><p className="text-[11px] text-ink-muted" data-testid="exam-identity">{me?.name} · {me?.student?.rollNumber ?? (st.attempt.isPreview ? 'Teacher preview' : '')}{me?.student?.enrollmentNumber ? ` · Enr ${me.student.enrollmentNumber}` : ''}</p></div></div>
        <div className="flex items-center gap-3">
          <span className={cx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-lg font-semibold', remaining < 60000 ? 'bg-red-50 text-bad' : remaining < 300000 ? 'bg-amber-50 text-warn' : 'bg-indigo-soft text-indigo')} data-testid="exam-timer"><Clock className="h-4 w-4" />{clock(remaining)}</span>
          {sec.fullscreenRequired && <span className={cx('hidden items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium sm:flex', fsLocked ? 'bg-red-50 text-bad' : 'bg-green-50 text-gog')} data-testid="fs-status">{fsLocked ? 'Full screen: exited' : 'Full screen: on'}</span>}
          <span className="hidden text-[11px] text-ink-muted lg:inline" data-testid="autosave-status">{Object.values(saving).includes('saving') ? 'Saving…' : Object.values(saving).includes('error') ? 'Save failed — retrying' : lastSaved ? 'All answers saved' : 'Autosave on'}</span>
          <span className="flex items-center gap-1 text-xs" title="Connection">{online ? <Wifi className="h-4 w-4 text-gog" /> : <WifiOff className="h-4 w-4 text-bad" />}<span className="hidden sm:inline">{online ? 'Online' : 'Offline — answers will sync'}</span></span>
          {sec.webcamMonitoring && <span className="flex items-center gap-1 text-xs" title="Camera"><Camera className={cx('h-4 w-4', cam.status === 'OK' ? 'text-gog' : 'text-warn')} /><span className="hidden sm:inline">{cam.status === 'OK' ? 'Camera on' : cam.status.replace('_', ' ').toLowerCase()}</span></span>}
          <ThemeToggle />
          <Button variant="success" onClick={() => setConfirmSubmit(true)} disabled={fsLocked} data-testid="submit-exam"><Send className="h-4 w-4" /> Submit Exam</Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="scroll-thin hidden w-52 shrink-0 overflow-y-auto border-r border-[#E2E8F0] bg-white p-4 md:block xl:w-60">
          <p className="text-xs font-semibold text-ink-muted">Questions</p>
          <div className="mt-2 grid grid-cols-5 gap-1.5" data-testid="q-nav">
            {order.map((qi, n) => (
              <button key={qi} disabled={locked || (as.oneWayNavigation && n < pos)} onClick={() => go(qi)} aria-label={`Question ${n + 1}`} className={cx('relative h-9 rounded-md text-xs font-semibold transition', qi === cur ? 'bg-indigo text-white ring-2 ring-indigo/30' : answers[qi]?.markedForReview ? 'bg-amber-400 text-white' : isAnswered(qi) ? 'bg-gog text-white' : 'bg-ink-bg text-ink hover:bg-indigo-soft')}>{n + 1}</button>
            ))}
          </div>
          <div className="mt-4 space-y-1 text-[11px] text-ink-muted">
            <p><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-gog" /> Attempted ({counts.answered})</p>
            <p><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-ink-bg ring-1 ring-ink-line" /> Not attempted ({order.length - counts.answered})</p>
            <p><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-amber-400" /> Marked for review ({counts.review})</p>
            <p><span className="mr-1 inline-block h-2.5 w-2.5 rounded bg-indigo" /> Current</p>
          </div>
          <div className="mt-4"><div className="h-1.5 rounded-full bg-ink-line"><div className="h-1.5 rounded-full bg-gog" style={{ width: `${(counts.answered / order.length) * 100}%` }} /></div><p className="mt-1 text-[11px] text-ink-muted">{counts.answered}/{order.length} answered</p></div>
          <p className="mt-4 text-[11px] text-ink-muted" data-testid="last-saved">{lastSaved ? `Last saved ${new Date(lastSaved).toLocaleTimeString('en-IN')}` : 'Answers save automatically'}</p>
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto p-4 lg:p-6">
          {as.announcements?.length > 0 && <div className="mb-3 flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900"><Megaphone className="mt-0.5 h-3.5 w-3.5" />{as.announcements[as.announcements.length - 1].message}</div>}
          {q && <QuestionView key={cur} q={q} n={pos + 1} total={order.length} answer={answers[cur]?.value} setAnswer={(v) => setAnswer(cur, v)} locked={locked} attemptId={a.id} allowed={as.allowedLanguages} saving={saving[cur]} onBlockedPaste={() => blockClip('paste', 'code editor')} blockPaste={!!sec.blockClipboard} />}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Button variant="outline" disabled={locked || pos === 0 || as.oneWayNavigation} onClick={() => go(order[pos - 1])} title={as.oneWayNavigation ? 'One question at a time: going back is not allowed' : undefined}><ChevronLeft className="h-4 w-4" /> Previous</Button>
              <Button variant="outline" disabled={locked} onClick={() => { const v = !answers[cur]?.markedForReview; setAnswers((x) => ({ ...x, [cur]: { ...x[cur], markedForReview: v } })); save(cur, { markedForReview: v }); }}><Flag className="h-4 w-4" /> {answers[cur]?.markedForReview ? 'Unmark review' : 'Mark for review'}</Button>
              <Button variant="ghost" disabled={locked} onClick={() => { setAnswers((x) => ({ ...x, [cur]: { ...x[cur], value: null } })); save(cur, { value: null }); }}><Eraser className="h-4 w-4" /> Clear response</Button>
            </div>
            <Button disabled={locked || pos === order.length - 1} onClick={() => go(order[pos + 1])} data-testid="next-q">Next <ChevronRight className="h-4 w-4" /></Button>
          </div>
        </main>
      </div>

      {/* Full-screen violation overlay */}
      {fsLocked && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-indigo-navy/90 p-6" role="alertdialog" aria-labelledby="fs-title" data-testid="fs-overlay">
          <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl">
            <ShieldAlert className="mx-auto h-12 w-12 text-bad" />
            <h2 id="fs-title" className="mt-3 text-xl font-bold tracking-wide text-bad">SECURITY WARNING</h2>
            <p className="mt-3 text-sm text-ink">You have exited full-screen mode.</p>
            {sec.autoSubmitOnFullscreenViolation ? (
              <>
                <p className="mt-1 text-sm text-ink">Please return to full-screen mode within {sec.fullscreenGraceSeconds} seconds to continue your examination.</p>
                <p className="mt-1 text-sm text-ink-muted">Your examination will be automatically submitted if you fail to return within the permitted time.</p>
                <p className="mt-5 font-mono text-5xl font-bold text-bad" data-testid="fs-countdown-student">{clock(fsLeft)}</p>
                <div className="mx-auto mt-3 h-2 w-full rounded-full bg-red-100"><div className="h-2 rounded-full bg-bad transition-all" style={{ width: `${Math.min(100, (fsLeft / ((sec.fullscreenGraceSeconds ?? 10) * 1000)) * 100)}%` }} /></div>
              </>
            ) : <p className="mt-1 text-sm text-ink">Return to full-screen mode to continue.</p>}
            <Button size="lg" className="mt-6 w-full" onClick={() => document.documentElement.requestFullscreen().catch(() => toast('Click again to allow full screen', 'error'))} data-testid="return-fs"><Maximize className="h-4 w-4" /> Return to Full Screen</Button>
            <p className="mt-3 text-[11px] text-ink-muted">Your timer keeps running. Answers already saved are safe.</p>
          </div>
        </div>
      )}
      {a.status === 'TEACHER_LOCKED' && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-indigo-navy/80 p-6"><div className="max-w-sm rounded-2xl bg-white p-8 text-center"><Lock className="mx-auto h-10 w-10 text-warn" /><p className="mt-3 font-semibold">Your examination has been temporarily locked by the teacher.</p><p className="mt-1 text-sm text-ink-muted">Please wait. Your timer is running and saved answers are safe.</p></div></div>}
      {as.status === 'PAUSED' && <div className="fixed inset-x-0 top-14 z-[60] mx-auto w-fit rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-white shadow">Examination paused by the teacher — answering is disabled.</div>}
      <Modal open={clipWarn} onClose={() => setClipWarn(false)} title="Not allowed" size="sm" footer={<Button onClick={() => setClipWarn(false)} data-testid="clip-ok">OK</Button>}>
        <p className="text-sm" data-testid="clip-warning">Copying and pasting are disabled during this examination. Please enter your answer manually.</p>
      </Modal>
      <Modal open={confirmSubmit} onClose={() => setConfirmSubmit(false)} title="Submit examination?" size="sm" footer={<><Button variant="outline" onClick={() => setConfirmSubmit(false)}>Continue exam</Button><Button variant="success" onClick={() => { setConfirmSubmit(false); submit(); }} data-testid="confirm-submit">Submit now</Button></>}>
        <p className="text-sm">You answered <b>{counts.answered}</b> of <b>{order.length}</b> questions{counts.review ? <> and marked <b>{counts.review}</b> for review</> : ''}. You cannot change answers after submitting.</p>
      </Modal>
    </div>
  );
}

/* ================================================================== */
/* Question rendering                                                  */
/* ================================================================== */
function QuestionView({ q, n, total, answer, setAnswer, locked, attemptId, allowed, saving, onBlockedPaste, blockPaste }: { q: any; n: number; total: number; answer: any; setAnswer: (v: any) => void; locked: boolean; attemptId: string; allowed?: string[]; saving?: string; onBlockedPaste: () => void; blockPaste: boolean }) {
  const numeric = ['INTEGER', 'NUMERICAL', 'DECIMAL', 'FORMULA'].includes(q.type);
  const isCode = CODE.includes(q.type) || q.type === 'SQL';
  const [hideProblem, setHideProblem] = useState(false);
  return (
    <div className={cx('min-w-0', isCode && 'grid gap-4', isCode && !hideProblem && 'lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]')}>
      {isCode && hideProblem ? (
        <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5">
          <p className="min-w-0 truncate text-[13px]"><span className="text-ink-muted">Question {n} · </span><span className="font-medium text-ink">{q.title}</span></p>
          <Button size="sm" variant="outline" onClick={() => setHideProblem(false)} data-testid="show-problem"><PanelLeftOpen className="h-4 w-4" /> Show problem</Button>
        </div>
      ) : (
      <section className={cx('min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5', isCode && 'scroll-thin lg:max-h-[calc(100vh-150px)] lg:overflow-y-auto')}>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="indigo">Question {n} of {total}</Badge><Badge>{TYPE_LABEL[q.type]}</Badge><Badge tone="green">{q.marks} marks</Badge>
          {saving && <span className="ml-auto text-ink-muted" data-testid="save-state">{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved ✓' : 'Not saved — retrying'}</span>}
          {isCode && <button onClick={() => setHideProblem(true)} className={cx('flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink-muted hover:bg-[#F1F5F9] hover:text-indigo', !saving && 'ml-auto')} data-testid="hide-problem"><PanelLeftClose className="h-3.5 w-3.5" /> Hide problem</button>}
        </div>
        <h2 className="question-body text-base font-medium text-ink" data-testid="q-text">{q.title}</h2>
        {q.body && <p className="question-body mt-2 text-sm text-ink">{q.body}</p>}
        {q.imageUrl && <img src={q.imageUrl} alt="Question figure" className="mt-3 max-h-80 rounded-lg border border-ink-line" draggable={false} />}
        {isCode && q.coding && (
          <div className="mt-4 space-y-3 text-sm">
            {q.coding.inputFormat && <div><p className="text-xs font-semibold text-ink-muted">Input format</p><p className="question-body">{q.coding.inputFormat}</p></div>}
            {q.coding.outputFormat && <div><p className="text-xs font-semibold text-ink-muted">Output format</p><p className="question-body">{q.coding.outputFormat}</p></div>}
            {q.coding.constraints && <div><p className="text-xs font-semibold text-ink-muted">Constraints</p><p className="question-body">{q.coding.constraints}</p></div>}
            {q.coding.sqlSchema && <div><p className="text-xs font-semibold text-ink-muted">Database</p><pre className="overflow-x-auto rounded bg-ink-bg p-2 text-xs">{q.coding.sqlSchema}</pre></div>}
            {q.coding.samples?.map((s: any, i: number) => (
              <div key={i} className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2"><div className="min-w-0"><p className="text-xs font-semibold text-ink-muted">Sample input {i + 1}</p><pre className="whitespace-pre-wrap break-words rounded bg-ink-bg p-2 text-xs">{s.input}</pre></div><div className="min-w-0"><p className="text-xs font-semibold text-ink-muted">Sample output {i + 1}</p><pre className="whitespace-pre-wrap break-words rounded bg-ink-bg p-2 text-xs">{s.output}</pre></div></div>
            ))}
          </div>
        )}
        {!isCode && (
          <div className="mt-5">
            {numeric && <Input inputMode="decimal" className="max-w-xs text-lg" placeholder={q.type === 'INTEGER' ? 'Enter an integer' : 'Enter a number'} value={answer ?? ''} disabled={locked} onChange={(e) => setAnswer(e.target.value)} data-testid="answer-input" autoComplete="off" />}
            {q.type === 'FILL_BLANK' && <Input className="max-w-md" placeholder="Your answer" value={answer ?? ''} disabled={locked} onChange={(e) => setAnswer(e.target.value)} data-testid="answer-input" autoComplete="off" />}
            {q.type === 'MULTI_BLANK' && <div className="space-y-2">{Array.from({ length: q.blanks ?? 1 }).map((_, i) => <div key={i} className="flex items-center gap-2"><span className="w-20 text-xs text-ink-muted">Blank {i + 1}</span><Input className="max-w-sm" value={(answer ?? [])[i] ?? ''} disabled={locked} onChange={(e) => { const v = [...(answer ?? Array(q.blanks).fill(''))]; v[i] = e.target.value; setAnswer(v); }} data-testid={`blank-input-${i}`} autoComplete="off" /></div>)}</div>}
            {q.type === 'OUTPUT_PREDICTION' && <Textarea className="font-mono" rows={4} placeholder="Exact output" value={answer ?? ''} disabled={locked} onChange={(e) => setAnswer(e.target.value)} data-testid="answer-input" spellCheck={false} />}
            {q.type === 'SHORT_ANSWER' && <Textarea rows={8} placeholder="Write your answer" value={answer ?? ''} disabled={locked} onChange={(e) => setAnswer(e.target.value)} data-testid="answer-input" />}
          </div>
        )}
      </section>
      )}
      {isCode && <CodePanel q={q} answer={answer} setAnswer={setAnswer} locked={locked} attemptId={attemptId} allowed={allowed} onBlockedPaste={onBlockedPaste} blockPaste={blockPaste} />}
    </div>
  );
}

function CodePanel({ q, answer, setAnswer, locked, attemptId, allowed, onBlockedPaste, blockPaste }: any) {
  const isSql = q.type === 'SQL';
  const langs: string[] = isSql ? ['sql'] : (q.coding?.languages?.length ? q.coding.languages : allowed ?? ['python']).filter((l: string) => !allowed?.length || allowed.includes(l) || q.coding?.languages?.includes(l));
  const lang = answer?.language ?? langs[0];
  const source = answer?.source ?? q.coding?.starterCode?.[lang] ?? '';
  const [custom, setCustom] = useState('');
  const [ver, setVer] = useState(0);
  const [out, setOut] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const run = async (useSamples: boolean) => {
    setBusy(true);
    setOut(null);
    setConsoleOpen(true);
    try { setOut(await api.post(`/exam/attempts/${attemptId}/run`, { qIndex: q.index, language: lang, source, customInput: custom, useSamples })); }
    catch (e: any) { setOut({ error: e.message }); } finally { setBusy(false); }
  };
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-3 py-2">
        <Select className="h-8 w-40 text-xs" value={lang} disabled={locked || isSql} onChange={(e) => { setAnswer({ language: e.target.value, source: q.coding?.starterCode?.[e.target.value] ?? '' }); setVer((v) => v + 1); }} aria-label="Language" data-testid="lang-select">{langs.map((l) => <option key={l} value={l}>{l}</option>)}</Select>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" disabled={locked} onClick={() => { setAnswer({ language: lang, source: q.coding?.starterCode?.[lang] ?? '' }); setVer((v) => v + 1); }}>Reset code</Button>
          <Button size="sm" variant="secondary" loading={busy} disabled={locked || !source.trim()} onClick={() => run(false)} data-testid="run-code"><Terminal className="h-3.5 w-3.5" /> {isSql ? 'Run query' : 'Run code'}</Button>
          {!isSql && <Button size="sm" loading={busy} disabled={locked || !source.trim()} onClick={() => run(true)} data-testid="run-samples">Run sample tests</Button>}
        </div>
      </div>
      <CodeEditor key={`${q.index}-${ver}`} language={lang} value={source} readOnly={locked} onChange={(v: string) => setAnswer({ language: lang, source: v })} blockPaste={blockPaste} onBlockedPaste={onBlockedPaste} heightClass={consoleOpen ? 'h-[max(300px,calc(100vh-470px))]' : 'h-[max(340px,calc(100vh-250px))]'} />
      <button onClick={() => setConsoleOpen((o) => !o)} className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] font-medium text-[#475569] hover:text-indigo dark:bg-[#202024]" aria-expanded={consoleOpen} data-testid="toggle-console">
        <span className="flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> Input &amp; output</span><ChevronDown className={cx('h-4 w-4 transition', !consoleOpen && 'rotate-180')} />
      </button>
      {consoleOpen && !isSql && <div className="border-t border-[#E2E8F0] p-3"><p className="mb-1 text-xs font-semibold text-ink-muted">Custom input</p><Textarea className="font-mono text-xs" rows={2} value={custom} onChange={(e) => setCustom(e.target.value)} data-testid="custom-input" spellCheck={false} /></div>}
      <div className={cx('scroll-thin max-h-56 overflow-auto border-t border-[#E2E8F0] bg-[#0f1226] p-3 font-mono text-xs text-gray-100', !consoleOpen && 'hidden')} data-testid="run-output">
        {!out && <p className="text-gray-400">Output will appear here. Hidden test cases are evaluated after you submit.</p>}
        {out?.error && <p className="text-red-300">{out.error}</p>}
        {out?.compileError && <><p className="text-red-300">Compilation error</p><pre className="whitespace-pre-wrap">{out.compileError}</pre></>}
        {out?.sql && (out.sql.status === 'OK' ? (
          <table className="text-left"><thead><tr>{out.sql.columns.map((c: string) => <th key={c} className="pr-4 text-gog-light">{c}</th>)}</tr></thead><tbody>{out.sql.rows.map((r: any[], i: number) => <tr key={i}>{r.map((c, j) => <td key={j} className="pr-4">{String(c)}</td>)}</tr>)}</tbody></table>
        ) : <p className="text-red-300">{out.sql.error}</p>)}
        {out?.results?.map((r: any, i: number) => (
          <div key={i} className="mb-3">
            <p className={r.passed === false ? 'text-red-300' : r.status === 'OK' ? 'text-green-300' : 'text-amber-300'}>{r.passed !== undefined ? `Sample test ${i + 1}: ${r.passed ? 'PASSED' : 'FAILED'}` : `Status: ${r.status}`}{r.timeMs != null ? ` · ${r.timeMs} ms` : ''}{r.status !== 'OK' ? ` · ${r.status.replace(/_/g, ' ')}` : ''}</p>
            {r.stdout && <pre className="whitespace-pre-wrap">{r.stdout}</pre>}
            {r.stderr && <pre className="whitespace-pre-wrap text-red-300">{r.stderr}</pre>}
            {r.passed === false && r.expected != null && <p className="text-gray-400">Expected: {r.expected}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ================================================================== */
/* Submitted                                                           */
/* ================================================================== */
function Submitted({ st }: { st: any }) {
  const a = st.attempt;
  const router = useRouter();
  const auto = a.status === 'AUTO_SUBMITTED';
  useEffect(() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => null); }, []);
  const [result, setResult] = useState<any>(null);
  useEffect(() => { if (a.resultPublished) api.get(`/exam/my/results/${a.id}`).then(setResult).catch(() => null); }, [a.resultPublished, a.id]);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ink-bg p-6">
      <div className="w-full max-w-lg rounded-2xl border border-ink-line bg-white p-8 text-center shadow-card" data-testid="submitted-screen">
        <BrandLogos size="sm" className="justify-center" />
        {a.status === 'REMOVED' ? <><XCircle className="mx-auto mt-6 h-12 w-12 text-ink-muted" /><h1 className="mt-3 text-xl font-semibold">You are not part of this examination</h1></> : auto ? (
          <>
            <AlertTriangle className="mx-auto mt-6 h-12 w-12 text-purple-600" />
            <h1 className="mt-3 text-xl font-semibold text-indigo-navy" data-testid="auto-submitted-title">Examination Automatically Submitted</h1>
            <p className="mt-2 text-sm text-ink-muted">{a.submitReason === 'FULLSCREEN_VIOLATION' ? 'Your examination has been automatically submitted because you exceeded the permitted full-screen exit duration.' : a.submitReason === 'TIME_UP' ? 'Your examination was submitted automatically because the time ended.' : 'Your examination was submitted because the examination ended.'}</p>
            <p className="mt-1 text-sm text-ink-muted">Your previously saved answers have been recorded.</p>
          </>
        ) : (
          <>
            <CheckCircle2 className="mx-auto mt-6 h-12 w-12 text-gog" />
            <h1 className="mt-3 text-xl font-semibold text-indigo-navy">Examination submitted</h1>
            <p className="mt-2 text-sm text-ink-muted">{a.submitReason === 'TEACHER_FORCE' ? 'Your teacher submitted your examination.' : 'Your answers have been recorded.'}</p>
          </>
        )}
        {result ? <p className="mt-5 text-3xl font-bold text-indigo" data-testid="instant-score">{result.score} / {result.maxScore}</p> : a.status !== 'REMOVED' && <p className="mt-5 text-xs text-ink-muted"><Info className="mr-1 inline h-3.5 w-3.5" />Results will appear in “My Results” once your teacher publishes them.</p>}
        <div className="mt-6 flex justify-center gap-2">
          {result && <Button variant="secondary" onClick={() => router.push(`/student/results/${a.id}`)}>View detailed result</Button>}
          <Button onClick={() => router.push(st.attempt.isPreview ? '/teacher/assessments' : '/student')}>Back to dashboard</Button>
        </div>
      </div>
    </div>
  );
}
