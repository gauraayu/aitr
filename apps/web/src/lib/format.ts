export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const fmtDate = (d?: string | Date | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtTime = (d?: string | Date | null) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
export const fmtDur = (sec?: number | null) => {
  if (!sec) return '0 s';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
};
export const clock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? `${String(h).padStart(2, '0')}:` : '') + `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
export const pct = (v?: number | null) => (v === null || v === undefined ? '—' : `${Math.round(v * 10) / 10}%`);

export const TYPE_LABEL: Record<string, string> = {
  INTEGER: 'Integer',
  NUMERICAL: 'Numerical',
  DECIMAL: 'Decimal',
  FILL_BLANK: 'Fill in the Blank',
  MULTI_BLANK: 'Multiple Blanks',
  CODING: 'Coding',
  OUTPUT_PREDICTION: 'Output Prediction',
  DEBUGGING: 'Debugging',
  CODE_COMPLETION: 'Code Completion',
  SQL: 'SQL Query',
  FORMULA: 'Formula-Based',
  SHORT_ANSWER: 'Short Answer',
};

export const STATUS_LABEL: Record<string, string> = {
  WAITING: 'Waiting', READY: 'Ready', IN_PROGRESS: 'Active', SECURITY_LOCKED: 'Full-screen violation', TEACHER_LOCKED: 'Locked by teacher',
  SUBMITTED: 'Submitted', AUTO_SUBMITTED: 'Auto-submitted', REMOVED: 'Removed',
  DRAFT: 'Draft', SCHEDULED: 'Scheduled', PUBLISHED: 'Published', LIVE: 'Live', PAUSED: 'Paused', ENDED: 'Ended', CANCELLED: 'Cancelled',
};
export const ROLE_LABEL: Record<string, string> = { HEAD_ADMIN: 'Head Admin', ADMIN: 'Admin', TEACHER: 'Professor / Teacher', STUDENT: 'Student' };
