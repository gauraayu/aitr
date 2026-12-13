'use client';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Play, Pause, Square, Clock, Megaphone, DoorClosed, DoorOpen, Table2, Video, ListChecks, AlertTriangle, MoreHorizontal, Columns3, Monitor, Bell,
  School, Copy, ZoomIn, ZoomOut, Maximize2, Search, UserX, Users, BookOpen, Shrink, Minimize2, X, Fullscreen,
} from 'lucide-react';
import { Button, Card, ErrorBox, LoadingBlock, Badge, Table, Tabs, Modal, Field, Input, Textarea, Select, useConfirm, useToast, statusTone, cx } from '@/components/ui';
import { api, download, qs } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { clock, fmtDur, fmtTime, STATUS_LABEL } from '@/lib/format';
import { LiveMediaGrid } from '@/components/LiveMedia';
import { setSidebarCollapsed } from '@/components/AppShell';
import { VirtualClassroom, seatRows } from '@/components/live/VirtualClassroom';
import { StudentMonitorPanel } from '@/components/live/StudentMonitorPanel';
import { deskStatus, DESK_META, PILL_ORDER, feedCategory, FEED_STYLE, FEED_FILTERS, type DeskKey } from '@/components/live/hallStatus';

const ALL_COLS = ['name', 'roll', 'q', 'attempted', 'progress', 'lastActivity', 'curInactive', 'totInactive', 'tab', 'fsExits', 'fsStatus', 'fsCountdown', 'clip', 'head', 'gaze', 'lookAway', 'faceMissing', 'multiFace', 'camera', 'audio', 'flags', 'conn', 'status', 'actions'] as const;
const DEFAULT_COLS = ['name', 'roll', 'q', 'progress', 'lastActivity', 'curInactive', 'tab', 'fsExits', 'fsStatus', 'fsCountdown', 'clip', 'flags', 'conn', 'status', 'actions'];
const COL_LABEL: Record<string, string> = { name: 'Student', roll: 'Roll No.', q: 'Current Q', attempted: 'Attempted', progress: 'Progress', lastActivity: 'Last Activity', curInactive: 'Current Inactivity', totInactive: 'Total Inactivity', tab: 'Tab Switches', fsExits: 'FS Exits', fsStatus: 'Full-Screen', fsCountdown: 'FS Countdown', clip: 'Copy-Paste', head: 'Head', gaze: 'Gaze', lookAway: 'Looking-Away', faceMissing: 'Face Missing', multiFace: 'Multi-Face', camera: 'Camera', audio: 'Audio', flags: 'Flags', conn: 'Connection', status: 'Status', actions: 'Actions' };

function Command() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const reduce = useReducedMotion();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<any>(null);
  const [view, setView] = useState('hall');
  const [cols, setCols] = useState<string[]>(DEFAULT_COLS);
  const [colsOpen, setColsOpen] = useState(false);
  const [events, setEvents] = useState<any[]>([]);
  const [feedFilter, setFeedFilter] = useState('all');
  const [focus, setFocus] = useState(false); // expanded live room: sidebar + side panel collapsed
  const [feedOpen, setFeedOpen] = useState(false); // notification drawer (small laptops / expanded view)
  useEffect(() => () => { if (focus) setSidebarCollapsed(false); }, [focus]);
  const [hallFs, setHallFs] = useState(false); // browser full screen of the classroom only
  useEffect(() => { const on = () => setHallFs(!!document.fullscreenElement); document.addEventListener('fullscreenchange', on); return () => document.removeEventListener('fullscreenchange', on); }, []);
  const [selected, setSelected] = useState<string | null>(params.get('attempt'));
  const [dialog, setDialog] = useState<null | { kind: string; attemptId?: string }>(null);
  const [text, setText] = useState('');
  const [minutes, setMinutes] = useState(5);
  const [now, setNow] = useState(Date.now());
  const [cameraAvail, setCameraAvail] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(1);
  const [statusFilter, setStatusFilter] = useState<DeskKey | null>(null);
  const [search, setSearch] = useState('');
  const [notJoinedOpen, setNotJoinedOpen] = useState(false);
  const skew = useRef(0);
  const hallRef = useRef<HTMLDivElement>(null);
  const pending = useRef(new Map<string, any>());

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/live/assessments/${id}`);
      skew.current = new Date(r.serverNow).getTime() - Date.now();
      setD(r);
      setEvents(r.events);
    } catch (e) { setErr(e); }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + skew.current), 500); return () => clearInterval(t); }, []);
  // Batched socket updates: row changes are collected and applied at most every 200 ms (smooth for 100–500 students).
  useEffect(() => {
    const flush = setInterval(() => {
      if (!pending.current.size) return;
      const batch = new Map(pending.current);
      pending.current.clear();
      setD((p: any) => {
        if (!p) return p;
        const rows = p.rows.map((r: any) => (batch.has(r.attemptId) ? { ...r, ...batch.get(r.attemptId) } : r));
        for (const [aid, row] of batch) if (!p.rows.some((r: any) => r.attemptId === aid)) rows.push(row);
        return { ...p, rows };
      });
    }, 200);
    return () => clearInterval(flush);
  }, []);
  useEffect(() => {
    const s = getSocket();
    const watch = () => s.emit('watch_exam', id, (r: any) => !r?.ok && toast('Live updates not authorised', 'error'));
    watch();
    s.on('connect', watch);
    const onRow = (row: any) => row?.attemptId && pending.current.set(row.attemptId, row);
    const onAct = (e: any) => { if (e?.message) setEvents((p) => [{ ...e, id: e.id ?? Math.random() }, ...p].slice(0, 400)); };
    const onStatus = () => load();
    const onCam = (e: any) => setCameraAvail((p) => new Set(p).add(e.attemptId));
    s.on('row_update', onRow);
    s.on('student_activity', onAct);
    s.on('exam_status', onStatus);
    s.on('camera_available', onCam);
    return () => { s.emit('unwatch_exam', id); s.off('connect', watch); s.off('row_update', onRow); s.off('student_activity', onAct); s.off('exam_status', onStatus); s.off('camera_available', onCam); };
  }, [id, load, toast]);

  const openSeat = useCallback((aid: string) => setSelected(aid), []);
  const closePanel = useCallback(() => setSelected(null), []);

  const counts = useMemo(() => {
    const c: Record<string, number> = Object.fromEntries(PILL_ORDER.map((k) => [k, 0]));
    if (!d) return c;
    const seated = seatRows(d.rows);
    for (const r of seated) { const k = deskStatus(r, now).key; c[k === 'locked' ? 'fullscreen' : k] += 1; }
    const capacity = Math.max(d.assessment.expectedStudents ?? d.summary.registered ?? 0, seated.length);
    c.empty = Math.max(0, capacity - seated.length);
    return c;
  }, [d, now]);

  const tableRows = useMemo(() => (d ? [...d.rows].filter((r: any) => !statusFilter || deskStatus(r, now).key === statusFilter).sort((a: any, b: any) => String(a.rollNumber).localeCompare(String(b.rollNumber))) : []), [d, statusFilter, now]);

  if (err) return <ErrorBox error={err} onRetry={load} />;
  if (!d) return <LoadingBlock rows={10} />;
  const as = d.assessment;
  const sum = d.summary;
  const seated = seatRows(d.rows);
  const capacity = Math.max(as.expectedStudents ?? sum.registered ?? 0, seated.length, 10);
  const joinedIds = new Set(d.rows.map((r: any) => String(r.studentId)));
  const notJoined = (d.notJoined ?? []).filter((s: any) => !joinedIds.has(String(s.studentId)));
  const g = as.group ?? {};
  const groupLine = [g.course, g.branch, g.academicYear, g.semester ? `Sem ${g.semester}` : null, g.section ? `Section ${g.section}` : null, g.room].filter(Boolean).join(' | ');
  const lastAnnouncement = as.announcements?.length ? as.announcements[as.announcements.length - 1].message : '';
  const boardText = `${as.title.toUpperCase()} — Join Code: ${as.code?.value ?? '—'} — ${as.durationMin} Minutes — ${lastAnnouncement || 'All the Best'}`;
  const remaining = as.startedAt && ['LIVE', 'PAUSED'].includes(as.status) ? new Date(as.startedAt).getTime() + as.durationMin * 60000 - now : null;
  const isLive = as.status === 'LIVE';

  const examCtl = async (action: string, extra: any = {}) => {
    try { await api.post(`/live/assessments/${id}/control`, { action, ...extra }); toast(`Done: ${action.replace('_', ' ')}`); load(); } catch (e: any) { toast(e.message, 'error'); }
  };
  const stuCtl = async (attemptId: string, action: string, extra: any = {}) => {
    try { await api.post(`/live/attempts/${attemptId}/control`, { action, ...extra }); toast('Action applied'); } catch (e: any) { toast(e.message, 'error'); }
  };
  const onAction = async (action: string, r: any) => {
    if (action === 'timeline') return setSelected(r.attemptId);
    if (action === 'review_flags') { setSelected(null); return setView('incidents'); }
    if (action === 'add5') return stuCtl(r.attemptId, 'extend', { minutes: 5, reason: 'Added 5 minutes from the live room' });
    if (['warn', 'extend'].includes(action)) { setText(''); setMinutes(5); return setDialog({ kind: action, attemptId: r.attemptId }); }
    if (['force_submit', 'reopen', 'lock', 'remove'].includes(action)) {
      const c = await confirm({ title: { force_submit: `Force submit ${r.name}'s examination?`, reopen: `Reopen ${r.name}'s examination?`, lock: `Lock ${r.name}'s examination?`, remove: `Remove ${r.name} from the waiting room?` }[action]!, danger: action !== 'reopen', reason: true, message: action === 'force_submit' ? 'All saved answers are kept and evaluated.' : action === 'reopen' ? 'The original submission stays in the audit history.' : undefined, confirmText: 'Confirm' });
      if (c) stuCtl(r.attemptId, action, { reason: c.reason, ...(action === 'reopen' ? { minutes: 10 } : {}) });
      return;
    }
    stuCtl(r.attemptId, action, action === 'system_check_exception' || action === 'camera_exempt' ? { reason: 'Approved by teacher' } : {});
  };
  const studentMenu = (r: any) => <StudentMenu r={r} onPick={(a) => onAction(a, r)} />;

  const cell = (r: any, k: string) => {
    const c = r.counters ?? {};
    switch (k) {
      case 'name': return <button className="text-left font-medium text-indigo hover:underline" onClick={() => setSelected(r.attemptId)}>{r.name}</button>;
      case 'roll': return <span className="font-mono text-xs">{r.rollNumber}</span>;
      case 'q': return ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(r.status) ? `Q${r.currentQuestion}` : '—';
      case 'attempted': return `${r.attempted}/${r.totalQuestions}`;
      case 'progress': return <div className="flex items-center gap-2"><div className="h-1.5 w-16 rounded-full bg-ink-line"><div className="h-1.5 rounded-full bg-gog" style={{ width: `${r.progress}%` }} /></div><span className="text-xs">{r.progress}%</span></div>;
      case 'lastActivity': return <span className="text-xs">{r.lastActivityAt ? fmtTime(r.lastActivityAt) : '—'}</span>;
      case 'curInactive': return r.inactive && r.inactiveSince ? <Badge tone="amber">{fmtDur(Math.max(0, Math.round((now - new Date(r.inactiveSince).getTime()) / 1000)))}</Badge> : '—';
      case 'totInactive': return fmtDur(c.inactivitySec);
      case 'tab': return c.tabSwitches || 0;
      case 'fsExits': return c.fullscreenExits || 0;
      case 'fsStatus': return as.security?.fullscreenRequired ? (r.fullscreen?.violationActive ? <Badge tone="red">Exited</Badge> : ['IN_PROGRESS'].includes(r.status) ? <Badge tone="green">Full screen</Badge> : '—') : <span className="text-xs text-ink-muted">n/a</span>;
      case 'fsCountdown': return r.fullscreen?.violationActive && r.fullscreen?.deadlineAt ? <span className="font-mono font-semibold text-bad" data-testid="fs-countdown">{clock(new Date(r.fullscreen.deadlineAt).getTime() - now)}</span> : '—';
      case 'clip': return c.clipboard || 0;
      case 'head': return r.camera?.head ?? '—';
      case 'gaze': return r.camera?.gaze ?? '—';
      case 'lookAway': return c.lookingAway || 0;
      case 'faceMissing': return c.faceMissing || 0;
      case 'multiFace': return c.multipleFaces || 0;
      case 'camera': return as.security?.webcamMonitoring ? <Badge tone={r.camera?.status === 'OK' ? 'green' : r.camera?.status === 'OFF' ? 'gray' : 'amber'}>{r.camera?.status ?? 'OFF'}</Badge> : <span className="text-xs text-ink-muted">off</span>;
      case 'audio': return c.audio || 0;
      case 'flags': return (c.flags ?? 0) > 0 ? <Badge tone="red">{c.flags}</Badge> : 0;
      case 'conn': return <Badge tone={r.connection === 'ONLINE' ? 'green' : r.connection === 'OFFLINE' ? 'gray' : 'blue'}>{r.connection === 'ONLINE' ? 'Online' : r.connection === 'OFFLINE' ? 'Offline' : 'Unknown'}</Badge>;
      case 'status': return <Badge tone={statusTone(r.status)}>{STATUS_LABEL[r.status]}{r.status === 'WAITING' && !r.admitted ? ' · not admitted' : ''}{r.status === 'WAITING' && r.admitted && !r.systemCheckPassed ? ' · system check' : ''}</Badge>;
      case 'actions': return studentMenu(r);
    }
  };

  const feed = events.filter((e: any) => {
    const f = FEED_FILTERS.find((x) => x[0] === feedFilter);
    return !f || !f[2].length || f[2].includes(feedCategory(e));
  });
  const copyCode = () => { navigator.clipboard?.writeText(as.code?.value ?? '').then(() => toast('Joining code copied')).catch(() => toast('Copy not allowed by the browser', 'error')); };
  const expand = () => { const next = !focus; setFocus(next); setSidebarCollapsed(next); setZoom(1); };

  const feedPanel = (drawer: boolean) => (
    <Card className={cx('flex min-w-0 flex-col', drawer ? 'h-full rounded-none border-0' : 'max-h-[calc(100vh-200px)] min-h-[420px] xl:sticky xl:top-[76px]')}>
          <div className="border-b border-[#E2E8F0] px-4 py-3">
            <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[15px] font-semibold text-indigo-navy"><Bell className="h-4 w-4" /> Live notifications</h3><span className="flex items-center gap-2"><span className="flex items-center gap-1 text-[11px] font-medium text-[#22A55B]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22A55B]" />Live</span>{drawer && <button onClick={() => setFeedOpen(false)} aria-label="Close notifications" className="rounded p-1 text-ink-muted hover:bg-[#F1F5F9]"><X className="h-4 w-4" /></button>}</span></div>
            <div className="mt-2 flex flex-wrap gap-1">{FEED_FILTERS.map(([k, label]) => <button key={k} onClick={() => setFeedFilter(k)} className={cx('rounded-md px-2 py-0.5 text-[11px] font-medium', feedFilter === k ? 'bg-indigo text-white' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]')}>{label}</button>)}</div>
          </div>
          <div className="scroll-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5" data-testid="live-feed">
            {feed.length === 0 && <p className="p-6 text-center text-xs text-ink-muted">No events yet. Students appear here as they join.</p>}
            {feed.map((e: any) => (
              <button key={e.id} onClick={() => e.attemptId && setSelected(String(e.attemptId))} className={cx('block w-full rounded-lg border border-l-[3px] border-[#EEF2F6] px-3 py-2 text-left transition hover:shadow-sm', FEED_STYLE[feedCategory(e)])}>
                <span className="block text-xs font-medium leading-snug text-indigo-navy">{e.message}</span>
                <span className="text-[10px] text-[#64748B]">{fmtTime(e.at)}{e.isFlag && ' · flag for review'}</span>
              </button>
            ))}
          </div>
        </Card>
  );
  return (
    <div className="space-y-4">
      {/* ---------------- Live room header ---------------- */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-[0_4px_18px_rgba(37,34,95,0.06)]" data-testid="live-header">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-indigo-navy" data-testid="live-title">{as.title}</h1>
              {isLive ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-extrabold tracking-wider text-[#E02424]" data-testid="live-badge">
                  <span className="relative flex h-2.5 w-2.5">{!reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#E02424] opacity-60" />}<span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#E02424]" /></span>LIVE
                </span>
              ) : <Badge tone={statusTone(as.status)}>{STATUS_LABEL[as.status]}</Badge>}
              <Badge tone={as.mode === 'EXAMINATION' ? 'red' : 'blue'}>{as.mode === 'EXAMINATION' ? 'Examination mode' : 'Assessment mode'}</Badge>
            </div>
            <p className="mt-1 text-sm text-[#475569]">{groupLine || g.name}{g.subject ? ` · ${g.subject}` : ''}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-[#64748B]">
              <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{as.teacherName}</span>
              <span className="flex items-center gap-1"><BookOpen className="h-3.5 w-3.5" />{as.totalQuestions} questions · {as.totalMarks ?? 0} marks</span>
              <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{as.durationMin} minutes</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0E7490]">Joining code</p>
              <div className="flex items-center gap-1.5"><span className="font-mono text-lg font-extrabold tracking-widest text-[#075985]" data-testid="live-code">{as.code?.value}</span><button onClick={copyCode} aria-label="Copy joining code" className="rounded p-1 text-[#0E7490] hover:bg-white"><Copy className="h-4 w-4" /></button></div>
              {as.code?.joiningClosed && <p className="text-[10px] font-semibold text-amber-700">Joining closed</p>}
            </div>
            <div className="text-center" data-testid="joined-counter">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">Students joined</p>
              <motion.p key={seated.length} initial={reduce ? false : { scale: 1.25, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="text-3xl font-extrabold leading-none text-indigo-navy"><span data-testid="joined-count">{seated.length}</span><span className="text-lg text-[#94A3B8]">/{capacity}</span></motion.p>
            </div>
            <div className={`rounded-xl px-3 py-1.5 text-center ${remaining !== null && remaining < 5 * 60000 ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'bg-[#191D40] text-white'}`} data-testid="live-timer">
              <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{as.status === 'PAUSED' ? 'Paused' : 'Remaining'}</p>
              <p className="font-mono text-2xl font-bold leading-tight">{remaining !== null ? clock(Math.max(0, remaining)) : `${as.durationMin}:00`}</p>
            </div>
          </div>
        </div>
        {/* status pills (each one filters the hall) */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter seats by status" data-testid="status-pills">
          {PILL_ORDER.map((k) => (
            <button key={k} onClick={() => setStatusFilter(statusFilter === k ? null : k)} aria-pressed={statusFilter === k} data-testid={`pill-${k}`}
              className={cx('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition', statusFilter === k ? 'border-indigo bg-indigo text-white' : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-indigo/40')}>
              <span className={`h-2 w-2 rounded-full ${DESK_META[k].dot}`} />{DESK_META[k].label} <b data-testid={`pill-count-${k}`}>{counts[k] ?? 0}</b>
            </button>
          ))}
          {statusFilter && <button onClick={() => setStatusFilter(null)} className="text-xs font-medium text-indigo underline">Clear filter</button>}
        </div>
      </div>

      {/* ---------------- whole-exam controls ---------------- */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {['PUBLISHED', 'SCHEDULED'].includes(as.status) && <Button variant="success" onClick={async () => (await confirm({ title: 'Start the examination?', message: `${sum.ready} students are ready, ${sum.waiting - sum.ready} still in checks.` })) && examCtl('start')} data-testid="start-exam"><Play className="h-4 w-4" /> Start examination</Button>}
          {as.status === 'LIVE' && <Button variant="outline" onClick={() => examCtl('pause')}><Pause className="h-4 w-4" /> Pause</Button>}
          {as.status === 'PAUSED' && <Button variant="success" onClick={() => examCtl('resume')}><Play className="h-4 w-4" /> Resume</Button>}
          {['LIVE', 'PAUSED'].includes(as.status) && <Button variant="outline" onClick={() => setDialog({ kind: 'extend_all' })}><Clock className="h-4 w-4" /> Extend time</Button>}
          {!['ENDED', 'CANCELLED'].includes(as.status) && <Button variant="outline" onClick={() => { setText(''); setDialog({ kind: 'announce' }); }} data-testid="announce"><Megaphone className="h-4 w-4" /> Announce</Button>}
          {!['ENDED', 'CANCELLED'].includes(as.status) && (as.code?.joiningClosed ? <Button variant="outline" onClick={() => examCtl('open_joining')}><DoorOpen className="h-4 w-4" /> Enable joining</Button> : <Button variant="outline" onClick={() => examCtl('close_joining')}><DoorClosed className="h-4 w-4" /> Disable joining</Button>)}
          <Button variant="outline" onClick={() => setNotJoinedOpen(true)} data-testid="not-joined-btn"><UserX className="h-4 w-4" /> Not joined ({notJoined.length})</Button>
          {['LIVE', 'PAUSED', 'PUBLISHED', 'SCHEDULED'].includes(as.status) && <Button variant="danger" onClick={async () => { const c = await confirm({ title: 'End the entire examination?', message: 'All running attempts will be submitted automatically with their saved answers.', danger: true, confirmText: 'End examination' }); if (c) examCtl('end'); }} data-testid="end-exam"><Square className="h-4 w-4" /> End</Button>}
        </div>
        <Tabs value={view} onChange={setView} tabs={[
          { value: 'hall', label: <span className="flex items-center gap-1.5"><School className="h-4 w-4" /> Live Room</span> },
          { value: 'table', label: <span className="flex items-center gap-1.5"><Table2 className="h-4 w-4" /> Table</span> },
          { value: 'webcam', label: <span className="flex items-center gap-1.5"><Video className="h-4 w-4" /> Webcam</span> },
          { value: 'screen', label: <span className="flex items-center gap-1.5"><Monitor className="h-4 w-4" /> Screens</span> },
          { value: 'incidents', label: <span className="flex items-center gap-1.5"><ListChecks className="h-4 w-4" /> Incident Review</span> },
        ]} />
      </div>

      <div className={cx('grid min-w-0 gap-4', !focus && 'xl:grid-cols-[minmax(0,1fr)_300px]')}>
        <div className="min-w-0">
          {view === 'hall' && (
            <div className={cx('space-y-2 bg-[#F5F7FA] dark:bg-[#121212]', hallFs && 'fixed inset-0 z-[45] flex flex-col p-4')} ref={hallRef}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative"><Search className="absolute left-2.5 top-2 h-4 w-4 text-[#94A3B8]" /><Input className="h-8 w-56 pl-8 text-xs" placeholder="Search name or roll number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search student" data-testid="hall-search" /></div>
                <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-white">
                  <button className="p-1.5 hover:bg-[#F1F5F9]" onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10))} aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></button>
                  <span className="w-11 text-center text-xs font-medium" data-testid="zoom-level">{Math.round(zoom * 100)}%</span>
                  <button className="p-1.5 hover:bg-[#F1F5F9]" onClick={() => setZoom((z) => Math.min(1.4, Math.round((z + 0.1) * 10) / 10))} aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></button>
                </div>
                <Button size="sm" variant="outline" onClick={() => setZoom(1)} data-testid="fit-screen"><Shrink className="h-4 w-4" /> Fit to screen</Button>
                <Button size="sm" variant={hallFs ? 'secondary' : 'outline'} data-testid="hall-fullscreen" onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else { setZoom(1); document.documentElement.requestFullscreen?.().catch(() => toast('Full screen is not available in this browser', 'error')); } }}>{hallFs ? <><Minimize2 className="h-4 w-4" /> Exit full screen</> : <><Fullscreen className="h-4 w-4" /> Full screen</>}</Button>
                {!hallFs && <Button size="sm" variant={focus ? 'secondary' : 'outline'} onClick={expand} data-testid="expand-room">{focus ? <><Minimize2 className="h-4 w-4" /> Exit expanded view</> : <><Maximize2 className="h-4 w-4" /> Expand live room</>}</Button>}
                <Button size="sm" variant="outline" className={cx(!focus && 'xl:hidden')} onClick={() => setFeedOpen(true)} data-testid="open-feed"><Bell className="h-4 w-4" /> Notifications{events.length > 0 && <span className="rounded bg-indigo px-1 text-[10px] text-white">{events.length > 99 ? '99+' : events.length}</span>}</Button>
                <span className="ml-auto hidden text-[12px] text-[#64748B] 2xl:inline">Click an occupied desk to open the student panel</span>
              </div>
              <VirtualClassroom rows={d.rows} capacity={capacity} now={now} boardText={boardText} teacherName={as.teacherName} teacherDesignation={as.teacherDesignation} live={isLive} zoom={zoom} statusFilter={statusFilter} search={search} onOpen={openSeat} fullscreen={hallFs} />
            </div>
          )}
          {view !== 'hall' && (
            <Card className="min-w-0">
              {view === 'table' && (
                <>
                  <div className="flex justify-end border-b border-ink-line px-3 py-1.5"><Button size="sm" variant="ghost" onClick={() => setColsOpen(true)}><Columns3 className="h-4 w-4" /> Columns</Button></div>
                  <Table compact rows={tableRows} rowKey={(r: any) => r.attemptId} testId="live-table" empty={<p className="p-8 text-center text-sm text-ink-muted">No students in this view yet. Share the code <b className="font-mono">{as.code?.value}</b>.</p>}
                    cols={cols.map((k) => ({ key: k, label: COL_LABEL[k], render: (r: any) => cell(r, k), align: ['tab', 'fsExits', 'clip', 'flags', 'lookAway', 'faceMissing', 'multiFace', 'audio'].includes(k) ? 'right' : undefined }))} />
                </>
              )}
              {view === 'webcam' && <LiveMediaGrid assessmentId={id} rows={tableRows} kind="camera" enabled={as.security?.liveWebcam && as.security.liveWebcam !== 'OFF'} flaggedOnly={as.security?.liveWebcam === 'FLAGGED_ONLY'} cameraAvail={cameraAvail} onRequest={(aid) => stuCtl(aid, 'request_camera')} />}
              {view === 'screen' && <LiveMediaGrid assessmentId={id} rows={tableRows} kind="screen" enabled={!!as.security?.liveScreenShare} />}
              {view === 'incidents' && <IncidentReview assessmentId={id} />}
            </Card>
          )}
        </div>

        {/* ---------------- live notifications: side panel on wide screens, drawer otherwise ---------------- */}
        {!focus && <div className="hidden min-w-0 xl:block">{feedPanel(false)}</div>}
      </div>
      {feedOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#191D40]/30" onMouseDown={(e) => e.target === e.currentTarget && setFeedOpen(false)}>
          <div className="modal-enter h-full w-[min(360px,100vw)] bg-white shadow-2xl" data-testid="feed-drawer">{feedPanel(true)}</div>
        </div>
      )}

      {/* dialogs */}
      <Modal open={dialog?.kind === 'announce'} onClose={() => setDialog(null)} title="Broadcast announcement" footer={<Button disabled={!text.trim()} onClick={() => { examCtl('announce', { message: text }); setDialog(null); }} data-testid="announce-send">Send to all students</Button>}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Question 4 has a typo: read 'array' instead of 'list'." data-testid="announce-text" />
      </Modal>
      <Modal open={dialog?.kind === 'warn'} onClose={() => setDialog(null)} title="Send warning to student" footer={<Button disabled={!text.trim()} onClick={() => { stuCtl(dialog!.attemptId!, 'warn', { message: text }); setDialog(null); }} data-testid="warn-send">Send warning</Button>}>
        <div className="mb-2 flex flex-wrap gap-2">{['Please keep your eyes on your screen.', 'Stay in full-screen mode.', 'Please face the camera.', 'Do not switch tabs during the examination.'].map((t) => <button key={t} className="rounded-full border border-ink-line px-2 py-1 text-xs hover:bg-ink-bg" onClick={() => setText(t)}>{t}</button>)}</div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} data-testid="warn-text" />
      </Modal>
      <Modal open={dialog?.kind === 'extend' || dialog?.kind === 'extend_all'} onClose={() => setDialog(null)} title={dialog?.kind === 'extend_all' ? 'Extend time for everyone' : 'Extend time for this student'} size="sm" footer={<Button onClick={() => { dialog?.kind === 'extend_all' ? examCtl('extend', { minutes }) : stuCtl(dialog!.attemptId!, 'extend', { minutes, reason: text || undefined }); setDialog(null); }} data-testid="extend-send">Extend</Button>}>
        <Field label="Extra minutes"><Input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></Field>
        {dialog?.kind === 'extend' && <Field label="Reason (optional)" className="mt-3"><Input value={text} onChange={(e) => setText(e.target.value)} /></Field>}
      </Modal>
      <Modal open={colsOpen} onClose={() => setColsOpen(false)} title="Visible columns" size="sm">
        <div className="grid grid-cols-2 gap-2">{ALL_COLS.map((k) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cols.includes(k)} onChange={(e) => setCols(e.target.checked ? ALL_COLS.filter((c) => cols.includes(c) || c === k) : cols.filter((c) => c !== k))} />{COL_LABEL[k]}</label>)}</div>
      </Modal>
      <Modal open={notJoinedOpen} onClose={() => setNotJoinedOpen(false)} title={`Not joined yet (${notJoined.length})`}>
        {notJoined.length === 0 ? <p className="text-sm text-ink-muted">Every eligible student has joined.</p> : (
          <ul className="max-h-[50vh] divide-y divide-ink-line overflow-y-auto text-sm" data-testid="not-joined-list">{notJoined.map((s: any) => <li key={s.studentId} className="flex justify-between py-2"><span>{s.name}</span><span className="font-mono text-xs text-ink-muted">{s.rollNumber}</span></li>)}</ul>
        )}
      </Modal>
      {selected && <StudentMonitorPanel attemptId={selected} assessment={as} now={now} onClose={closePanel} onAction={onAction} />}
    </div>
  );
}

function summarize(rows: any[], registered: number) {
  const run = (r: any) => ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(r.status);
  return {
    registered, joined: rows.length,
    waiting: rows.filter((r) => ['WAITING', 'READY'].includes(r.status)).length,
    ready: rows.filter((r) => r.status === 'READY').length,
    active: rows.filter((r) => run(r) && !r.inactive && r.connection !== 'OFFLINE').length,
    inactive: rows.filter((r) => run(r) && r.inactive).length,
    flagged: rows.filter((r) => (r.counters?.flags ?? 0) > 0).length,
    disconnected: rows.filter((r) => r.connection === 'OFFLINE' && !['SUBMITTED', 'AUTO_SUBMITTED', 'REMOVED'].includes(r.status)).length,
    submitted: rows.filter((r) => r.status === 'SUBMITTED').length,
    autoSubmitted: rows.filter((r) => r.status === 'AUTO_SUBMITTED').length,
  };
}

function StudentMenu({ r, onPick }: { r: any; onPick: (a: string) => void }) {
  const [open, setOpen] = useState(false);
  const running = ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(r.status);
  const done = ['SUBMITTED', 'AUTO_SUBMITTED'].includes(r.status);
  const items: [string, string, boolean][] = [
    ['timeline', 'View activity timeline', true],
    ['admit', 'Admit student', r.status === 'WAITING' && !r.admitted],
    ['system_check_exception', 'Approve system-check exception', ['WAITING', 'READY'].includes(r.status) && !r.systemCheckPassed],
    ['remove', 'Remove from waiting room', ['WAITING', 'READY'].includes(r.status)],
    ['warn', 'Send individual warning', running],
    ['lock', 'Temporarily lock examination', r.status === 'IN_PROGRESS'],
    ['unlock', 'Unlock examination', r.status === 'TEACHER_LOCKED'],
    ['extend', 'Extend this student’s time', running],
    ['allow_reconnect', 'Allow reconnection', running],
    ['request_camera', 'Request live camera (Phase 2)', running],
    ['camera_exempt', 'Approve camera exemption', !done],
    ['force_submit', 'Force submit (reason required)', running],
    ['reopen', 'Reopen examination', done],
  ];
  return (
    <div className="relative">
      <button aria-label={`Actions for ${r.name}`} className="rounded p-1 hover:bg-ink-bg" onClick={() => setOpen(!open)} data-testid={`menu-${r.rollNumber}`}><MoreHorizontal className="h-4 w-4" /></button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-1 w-60 rounded-lg border border-ink-line bg-white py-1 shadow-xl">
            {items.filter((i) => i[2]).map(([k, t]) => <button key={k} className={cx('block w-full px-3 py-1.5 text-left text-sm hover:bg-ink-bg', ['force_submit', 'remove', 'lock'].includes(k) && 'text-bad')} onClick={() => { setOpen(false); onPick(k); }} data-testid={`act-${k}`}>{t}</button>)}
          </div>
        </>
      )}
    </div>
  );
}

function IncidentReview({ assessmentId }: { assessmentId: string }) {
  const toast = useToast();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<any[] | null>(null);
  const load = useCallback(() => api.get(`/live/incidents${qs({ assessmentId, type, reviewStatus: status, limit: 200 })}`).then((r) => setItems(r.items)), [assessmentId, type, status]);
  useEffect(() => { load(); }, [load]);
  return (
    <div>
      <div className="flex flex-wrap gap-2 border-b border-ink-line p-3">
        <Select className="h-8 w-48 text-xs" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{['FULLSCREEN_EXIT', 'TAB_SWITCH', 'CLIPBOARD', 'INACTIVITY', 'HEAD_MOVEMENT', 'GAZE', 'FACE_MISSING', 'MULTIPLE_FACES', 'CAMERA', 'AUDIO', 'MULTIPLE_LOGIN', 'SCREEN_SHARE_STOPPED', 'AUTO_SUBMIT'].map((t) => <option key={t}>{t}</option>)}</Select>
        <Select className="h-8 w-48 text-xs" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any review status</option>{['PENDING_REVIEW', 'REVIEWED', 'DISMISSED', 'REQUIRES_ATTENTION', 'CONFIRMED_VIOLATION'].map((t) => <option key={t}>{t}</option>)}</Select>
        <Button size="sm" variant="ghost" onClick={() => download(`/reports/generate?kind=ASSESSMENT&assessmentId=${assessmentId}&format=xlsx`)}>Export</Button>
      </div>
      {!items ? <LoadingBlock /> : (
        <Table compact rows={items} testId="incident-table" cols={[
          { key: 'at', label: 'Time', render: (r: any) => fmtTime(r.at) },
          { key: 's', label: 'Student', render: (r: any) => `${r.studentId?.name} (${r.studentId?.student?.rollNumber})` },
          { key: 'type', label: 'Type', render: (r: any) => <Badge tone={['HIGH', 'CRITICAL'].includes(r.severity) ? 'red' : 'amber'}>{r.type.replace(/_/g, ' ')}</Badge> },
          { key: 'message', label: 'Details', render: (r: any) => <span className="text-xs">{r.message}</span> },
          { key: 'durationSec', label: 'Duration', render: (r: any) => (r.durationSec != null ? `${r.durationSec}s` : '—') },
          { key: 'autoAction', label: 'Auto action', render: (r: any) => r.autoAction?.replace(/_/g, ' ').toLowerCase() ?? '—' },
          { key: 'rv', label: 'Review', render: (r: any) => (
            <Select className="h-8 w-44 text-xs" value={r.reviewStatus ?? 'PENDING_REVIEW'} onChange={async (e) => { const remarks = e.target.value === 'CONFIRMED_VIOLATION' ? prompt('Remarks for confirmed policy violation') ?? '' : undefined; await api.patch(`/live/incidents/${r._id}`, { reviewStatus: e.target.value, remarks }); toast('Review saved'); load(); }}>
              {['PENDING_REVIEW', 'REVIEWED', 'DISMISSED', 'REQUIRES_ATTENTION', 'CONFIRMED_VIOLATION'].map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ').toLowerCase()}</option>)}
            </Select>
          ) },
        ]} />
      )}
      <p className="p-3 text-[11px] text-ink-muted"><AlertTriangle className="mr-1 inline h-3 w-3" /> Detected events are review indicators, not proof. Only “confirmed violation” records a policy violation, and marks are never changed automatically.</p>
    </div>
  );
}

export default function Page() {
  return <Suspense><Command /></Suspense>;
}
