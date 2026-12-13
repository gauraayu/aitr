'use client';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { X, Clock, Activity, ListOrdered, MousePointerClick, Moon, Hourglass, AlertTriangle, Send, Plus, TimerReset, Lock, Unlock, Square, Flag, RefreshCw, RotateCcw, UserCheck, UserX, Download, Wifi, WifiOff, Camera, ClipboardX, Maximize, AppWindow, Bell } from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { fmtDur, fmtTime, fmtDateTime } from '@/lib/format';
import { deskStatus, DESK_META, initialsOf, avatarFor, feedCategory } from './hallStatus';

const DOT: Record<string, string> = { joining: 'bg-[#06B6D4]', activity: 'bg-[#22A55B]', inactivity: 'bg-[#EAB308]', browser: 'bg-[#F97316]', security: 'bg-[#E02424]', connectivity: 'bg-[#94A3B8]', submission: 'bg-[#2563EB]' };
const TITLE: Record<string, string> = {
  JOINED: 'Joined the assessment', SYSTEM_CHECK: 'System check', STARTED: 'Examination started', QUESTION_OPENED: 'Opened question', ANSWER_SAVED: 'Answer saved', CODE_RUN: 'Code executed',
  FULLSCREEN_EXIT: 'Exited full screen', FULLSCREEN_RESTORED: 'Returned to full screen', TAB_SWITCH: 'Browser tab switched', FOCUS_LOSS: 'Window lost focus', CLIPBOARD: 'Paste blocked',
  INACTIVITY: 'Inactivity', ACTIVITY_RESUMED: 'Activity resumed', CONNECTION: 'Connection', MULTIPLE_LOGIN: 'Second device login', PAGE_RELOAD: 'Page reloaded', TEACHER_WARNING: 'Teacher warning',
  TEACHER_ACTION: 'Teacher action', AUTO_SUBMIT: 'Auto-submitted', SUBMITTED: 'Submitted', WATERMARK_TAMPER: 'Watermark tampering', HEAD_MOVEMENT: 'Head movement', GAZE: 'Gaze deviation',
  FACE_MISSING: 'Face missing', MULTIPLE_FACES: 'Multiple faces', CAMERA: 'Camera', AUDIO: 'Background noise', SCREEN_SHARE_STOPPED: 'Screen sharing stopped',
};

type Props = { attemptId: string; assessment: any; now: number; onClose: () => void; onAction: (action: string, row: any) => void };

/** Large two-column monitoring panel opened from a desk. Stays in the live room and updates in real time. */
export function StudentMonitorPanel({ attemptId, assessment, now, onClose, onAction }: Props) {
  const [t, setT] = useState<any>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    let alive = true;
    const load = () => api.get(`/live/attempts/${attemptId}/timeline`).then((x) => alive && setT(x)).catch(() => null);
    load();
    const s = getSocket();
    const onAct = (e: any) => String(e?.attemptId) === attemptId && load();
    const onRow = (r: any) => r?.attemptId === attemptId && setT((p: any) => (p ? { ...p, attempt: { ...p.attempt, ...r } } : p));
    s.on('student_activity', onAct);
    s.on('row_update', onRow);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { alive = false; s.off('student_activity', onAct); s.off('row_update', onRow); window.removeEventListener('keydown', esc); };
  }, [attemptId, onClose]);

  const a = t?.attempt;
  const st = a ? deskStatus(a, now) : null;
  const meta = st ? DESK_META[st.key] : null;
  const c = a?.counters ?? {};
  const camOn = !!assessment.security?.webcamMonitoring;
  const running = a && ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(a.status);
  const done = a && ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status);
  const waiting = a && ['WAITING', 'READY'].includes(a.status);
  const sinceSec = (d?: string) => (d ? Math.max(0, Math.round((now - new Date(d).getTime()) / 1000)) : null);
  const qTitle = a && t.questionTimes?.[a.currentQuestion - 1]?.title;
  const statusText = !a ? '' : a.status === 'IN_PROGRESS' ? `${a.inactive ? 'Inactive' : 'Writing'} — ${a.fullscreen?.isFull === false && assessment.security?.fullscreenRequired ? 'not in full screen' : 'in full screen'}` : st!.tag;
  const av = a ? avatarFor(String(a.rollNumber ?? a.studentId)) : null;

  const csv = () => {
    const rows = [['Time', 'Activity', 'Details', 'Severity', 'Duration (s)', 'Question'], ...t.events.map((e: any) => [fmtDateTime(e.at), TITLE[e.type] ?? e.type, e.message, e.severity, e.durationSec ?? '', e.qIndex != null ? `Q${e.qIndex + 1}` : ''])];
    const el = document.createElement('a');
    el.href = URL.createObjectURL(new Blob([rows.map((r: any[]) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    el.download = `activity-${a.rollNumber ?? attemptId}.csv`;
    el.click();
  };

  return (
    <div className="fixed inset-0 z-[48] flex items-center justify-center bg-[#191D40]/40 p-3 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="flex max-h-[94vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={a ? `Monitoring panel for ${a.name}` : 'Student monitoring panel'}
        data-testid="monitor-panel"
      >
        {!a ? (
          <div className="p-10 text-center text-sm text-ink-muted">Loading student…</div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Individual student monitoring · {assessment.title}</p>
              <button onClick={onClose} className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]" aria-label="Close monitoring panel"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[40%_60%] lg:overflow-hidden">
              {/* ---------------- left: profile, info, progress, metrics ---------------- */}
              <div className="space-y-4 border-[#E2E8F0] p-6 lg:overflow-y-auto lg:border-r">
                <div className="flex items-center gap-4">
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white shadow" style={{ background: av!.shirt }}>{initialsOf(a.name)}</span>
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-extrabold text-indigo-navy" data-testid="monitor-name">{a.name}</h2>
                    <p className="text-sm text-[#475569]">Roll Number: <span className="font-mono font-semibold" data-testid="monitor-roll">{a.rollNumber ?? '—'}</span></p>
                    <p className="text-sm text-[#475569]">Enrollment Number: <span className="font-mono font-semibold">{a.enrollmentNumber ?? t.student?.student?.enrollmentNumber ?? '—'}</span></p>
                    <span className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta!.tag}`} data-testid="monitor-status"><span className={`h-2 w-2 rounded-full ${meta!.dot}`} />{meta!.label}{st!.tag && st!.tag !== meta!.label ? ` · ${st!.tag}` : ''}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
                  <Info icon={<Clock />} label="Joined at" value={a.joinedAt ? fmtTime(a.joinedAt) : '—'} />
                  <Info icon={<Activity />} label="Current status" value={statusText} />
                  <Info icon={<ListOrdered />} label="Current question" value={running ? `Q${a.currentQuestion}${qTitle ? ` — ${qTitle}` : ''}` : '—'} />
                  <Info icon={<MousePointerClick />} label="Last activity" value={a.lastActivityAt ? `${fmtDur(sinceSec(a.lastActivityAt) ?? 0)} ago` : '—'} />
                  <Info icon={<Moon />} label="Current inactivity" value={a.inactive ? fmtDur(sinceSec(a.inactiveSince) ?? 0) : '0 s'} warn={!!a.inactive} />
                  <Info icon={<Hourglass />} label="Total inactivity" value={fmtDur(c.inactivitySec ?? 0)} />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-sm"><span className="font-semibold text-indigo-navy">Examination progress</span><span className="text-[#475569]" data-testid="monitor-progress">{a.attempted} of {a.totalQuestions} questions attempted</span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#E2E8F0]"><motion.div className="h-full rounded-full bg-gradient-to-r from-[#0E7490] to-[#22A55B]" initial={false} animate={{ width: `${a.progress ?? 0}%` }} transition={{ duration: reduce ? 0 : 0.6 }} /></div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4" data-testid="monitor-metrics">
                  <Metric icon={<AppWindow />} label="Tab switches" value={c.tabSwitches ?? 0} tone="orange" />
                  <Metric icon={<Maximize />} label="Full-screen exits" value={c.fullscreenExits ?? 0} tone="red" />
                  <Metric icon={<ClipboardX />} label="Copy-paste attempts" value={c.clipboard ?? 0} tone="orange" />
                  <Metric icon={<Bell />} label="Warnings" value={c.warnings ?? 0} tone="amber" />
                  <Metric icon={<AppWindow />} label="Focus losses" value={c.focusLoss ?? 0} tone="amber" />
                  <Metric icon={<Flag />} label="Total flags" value={c.flags ?? 0} tone="red" />
                  <Metric icon={<Camera />} label="Camera alerts" value={camOn ? (c.cameraAlerts ?? 0) + (c.faceMissing ?? 0) + (c.multipleFaces ?? 0) : 'Off for this test'} tone="gray" />
                  <Metric icon={a.connection === 'OFFLINE' ? <WifiOff /> : <Wifi />} label="Connection" value={a.connection === 'ONLINE' ? 'Online' : a.connection === 'OFFLINE' ? 'Offline' : 'Unknown'} tone={a.connection === 'OFFLINE' ? 'gray' : 'green'} />
                </div>
              </div>

              {/* ---------------- right: live activity timeline ---------------- */}
              <div className="flex min-h-[320px] flex-col lg:overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-3">
                  <div>
                    <h3 className="text-base font-bold text-indigo-navy">Live activity timeline</h3>
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[#22A55B]"><span className={`h-2 w-2 rounded-full bg-[#22A55B] ${reduce ? '' : 'animate-pulse'}`} />Live — updates without refresh</p>
                  </div>
                  <button onClick={csv} className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"><Download className="h-3.5 w-3.5" /> Export</button>
                </div>
                <ol className="flex-1 overflow-y-auto px-6 py-4" data-testid="timeline">
                  {[...t.events].reverse().filter((e: any) => !['ANSWER_SAVED', 'QUESTION_OPENED'].includes(e.type)).map((e: any) => {
                    const cat = feedCategory(e);
                    return (
                      <li key={e._id} className="relative border-l-2 border-[#E2E8F0] pb-4 pl-5 last:pb-0">
                        <span className={`absolute -left-[7px] top-1 h-3 w-3 rounded-full ring-2 ring-white ${DOT[cat]}`} />
                        <p className="font-mono text-[11px] text-[#64748B]">{fmtTime(e.at)}</p>
                        <p className="text-sm font-semibold text-indigo-navy">{TITLE[e.type] ?? e.type.replace(/_/g, ' ').toLowerCase()}{e.durationSec != null && e.type !== 'ACTIVITY_RESUMED' ? ` · ${fmtDur(e.durationSec)}` : ''}</p>
                        <p className="text-xs text-[#475569]">{e.message}{e.qIndex != null ? ` · Question ${e.qIndex + 1}` : ''}</p>
                        {e.isFlag && <span className="mt-1 inline-block rounded bg-[#FDE8E8] px-1.5 text-[10px] font-semibold text-[#B91C1C]">Flag · {String(e.reviewStatus ?? 'pending review').replace(/_/g, ' ').toLowerCase()}</span>}
                      </li>
                    );
                  })}
                </ol>
                <p className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-2.5 text-[11px] text-[#64748B]"><AlertTriangle className="mr-1 inline h-3 w-3" />Monitoring flags are provided for teacher review. They do not automatically reduce academic marks.</p>
              </div>
            </div>

            {/* ---------------- controls ---------------- */}
            <div className="flex flex-wrap gap-2 border-t border-[#E2E8F0] bg-white px-6 py-3" data-testid="monitor-actions">
              {running && <Btn onClick={() => onAction('warn', a)} icon={<Send />} tone="indigo" testId="panel-warn">Send warning</Btn>}
              {running && <Btn onClick={() => onAction('add5', a)} icon={<Plus />} testId="panel-add5">Add 5 minutes</Btn>}
              {running && <Btn onClick={() => onAction('extend', a)} icon={<TimerReset />}>Extend custom time</Btn>}
              {a.status === 'IN_PROGRESS' && <Btn onClick={() => onAction('lock', a)} icon={<Lock />}>Lock examination</Btn>}
              {a.status === 'TEACHER_LOCKED' && <Btn onClick={() => onAction('unlock', a)} icon={<Unlock />}>Unlock examination</Btn>}
              {running && <Btn onClick={() => onAction('allow_reconnect', a)} icon={<RefreshCw />}>Allow reconnection</Btn>}
              {(c.flags ?? 0) > 0 && <Btn onClick={() => onAction('review_flags', a)} icon={<Flag />}>Review flags</Btn>}
              {waiting && !a.admitted && <Btn onClick={() => onAction('admit', a)} icon={<UserCheck />} tone="green">Admit student</Btn>}
              {waiting && !a.systemCheckPassed && <Btn onClick={() => onAction('system_check_exception', a)} icon={<UserCheck />}>Approve system-check exception</Btn>}
              {waiting && <Btn onClick={() => onAction('remove', a)} icon={<UserX />} tone="red">Remove from waiting room</Btn>}
              {done && <Btn onClick={() => onAction('reopen', a)} icon={<RotateCcw />}>Reopen attempt</Btn>}
              {running && <Btn onClick={() => onAction('force_submit', a)} icon={<Square />} tone="red" testId="panel-force">Force submit</Btn>}
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}

function Info({ icon, label, value, warn }: { icon: React.ReactNode; label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className={`rounded-xl border p-2.5 ${warn ? 'border-[#FACC15]/60 bg-[#FFFCEF]' : 'border-[#E2E8F0] bg-[#F8FAFC]'}`}>
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}{label}</p>
      <p className="mt-0.5 line-clamp-2 text-[13px] font-semibold text-indigo-navy">{value}</p>
    </div>
  );
}
const TONES: Record<string, string> = { orange: 'text-[#C2410C] bg-[#FFF3E8]', red: 'text-[#B91C1C] bg-[#FDECEC]', amber: 'text-[#8A6A00] bg-[#FEF8DC]', gray: 'text-[#475569] bg-[#F1F5F9]', green: 'text-[#167A41] bg-[#E7F6EC]' };
function Metric({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone: string }) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] p-2.5">
      <span className={`inline-flex rounded-lg p-1.5 [&_svg]:h-3.5 [&_svg]:w-3.5 ${TONES[tone]}`}>{icon}</span>
      <p className="mt-1 text-[11px] leading-tight text-[#64748B]">{label}</p>
      <p className={`font-bold text-indigo-navy ${typeof value === 'string' && value.length > 8 ? 'text-xs' : 'text-lg'}`}>{value}</p>
    </div>
  );
}
function Btn({ children, icon, onClick, tone, testId }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void; tone?: 'indigo' | 'red' | 'green'; testId?: string }) {
  const cls = tone === 'indigo' ? 'bg-indigo text-white hover:bg-indigo-deep border-indigo' : tone === 'red' ? 'border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEF2F2]' : tone === 'green' ? 'border-[#86EFAC] text-[#167A41] hover:bg-[#F0FDF4]' : 'border-[#E2E8F0] text-indigo-navy hover:bg-[#F8FAFC]';
  return <button type="button" onClick={onClick} data-testid={testId} className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition [&_svg]:h-4 [&_svg]:w-4 ${cls}`}>{icon}{children}</button>;
}
