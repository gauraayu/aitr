/** Desk status for the Virtual Examination Hall. Each state comes from real attempt fields only. */
export type DeskKey = 'active' | 'inactive' | 'tab' | 'fullscreen' | 'offline' | 'check' | 'submitted' | 'auto' | 'locked' | 'empty';

export const DESK_META: Record<DeskKey, { label: string; dot: string; ring: string; tag: string; text: string }> = {
  active: { label: 'Active', dot: 'bg-[#22A55B]', ring: 'ring-transparent', tag: 'bg-[#E7F6EC] text-[#167A41]', text: '#22A55B' },
  inactive: { label: 'Inactive', dot: 'bg-[#EAB308]', ring: 'ring-[#FACC15]/70', tag: 'bg-[#FEF8DC] text-[#8A6A00]', text: '#EAB308' },
  tab: { label: 'Tab switch / focus loss', dot: 'bg-[#F97316]', ring: 'ring-[#FB923C]', tag: 'bg-[#FFEEDF] text-[#B54708]', text: '#F97316' },
  fullscreen: { label: 'Full-screen violation', dot: 'bg-[#E02424]', ring: 'ring-[#E02424]', tag: 'bg-[#FDE8E8] text-[#B91C1C]', text: '#E02424' },
  locked: { label: 'Locked by teacher', dot: 'bg-[#E02424]', ring: 'ring-[#E02424]/60', tag: 'bg-[#FDE8E8] text-[#B91C1C]', text: '#E02424' },
  offline: { label: 'Disconnected', dot: 'bg-[#94A3B8]', ring: 'ring-transparent', tag: 'bg-[#EEF1F5] text-[#475569]', text: '#94A3B8' },
  check: { label: 'System check', dot: 'bg-[#06B6D4]', ring: 'ring-[#22D3EE]/70', tag: 'bg-[#E0F7FB] text-[#0E7490]', text: '#06B6D4' },
  submitted: { label: 'Submitted', dot: 'bg-[#2563EB]', ring: 'ring-transparent', tag: 'bg-[#E6EEFD] text-[#1D4ED8]', text: '#2563EB' },
  auto: { label: 'Auto-submitted', dot: 'bg-[#7C3AED]', ring: 'ring-[#8B5CF6]/50', tag: 'bg-[#F1EAFE] text-[#6D28D9]', text: '#7C3AED' },
  empty: { label: 'Empty seat', dot: 'bg-[#CBD5E1]', ring: 'ring-transparent', tag: 'bg-[#F1F5F9] text-[#64748B]', text: '#CBD5E1' },
};

export const PILL_ORDER: DeskKey[] = ['active', 'inactive', 'tab', 'fullscreen', 'offline', 'check', 'submitted', 'auto', 'empty'];

const TAB_WINDOW_MS = 20_000; // a tab switch shows on the desk for 20 s, then the live state takes over again

export function fmtIdle(sec: number) {
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m${sec % 60 >= 30 && sec < 600 ? ' 30s' : ''}`;
}

export function deskStatus(r: any, now: number): { key: DeskKey; tag: string } {
  if (r.status === 'AUTO_SUBMITTED') return { key: 'auto', tag: 'Auto-submitted' };
  if (r.status === 'SUBMITTED') return { key: 'submitted', tag: 'Submitted ✓' };
  if (r.connection === 'OFFLINE') return { key: 'offline', tag: r.attempted > 0 || r.status === 'IN_PROGRESS' ? 'Offline · saved' : 'Offline' };
  if (r.fullscreen?.violationActive || r.status === 'SECURITY_LOCKED') {
    const left = r.fullscreen?.deadlineAt ? Math.max(0, Math.ceil((new Date(r.fullscreen.deadlineAt).getTime() - now) / 1000)) : null;
    return { key: 'fullscreen', tag: left != null ? `Back in ${left}s` : 'Full-screen exit' };
  }
  if (r.status === 'TEACHER_LOCKED') return { key: 'locked', tag: 'Locked' };
  if (r.status === 'WAITING' || r.status === 'READY') {
    if (r.status === 'WAITING' && !r.admitted) return { key: 'check', tag: 'Waiting room' };
    return { key: 'check', tag: r.status === 'READY' ? 'Ready' : 'System check' };
  }
  if (r.lastAwayAt && now - new Date(r.lastAwayAt).getTime() < TAB_WINDOW_MS) return { key: 'tab', tag: 'Tab switched' };
  if (r.inactive) {
    const sec = r.inactiveSince ? Math.max(0, Math.round((now - new Date(r.inactiveSince).getTime()) / 1000)) : 60;
    return { key: 'inactive', tag: `Idle ${fmtIdle(sec)}` };
  }
  return { key: 'active', tag: 'Writing' };
}

/* Stable illustrated look per student (derived from roll number). It never claims to be the student's real appearance. */
const SKIN = ['#F3C9A1', '#E8B48A', '#D49A6A', '#B97A4E', '#8D5A3B', '#F6D5B8'];
const HAIR = ['#1F1A17', '#2E1F16', '#3B2A20', '#4A3324', '#141414', '#5B3A24'];
const SHIRT = ['#3B6FD8', '#16A3B8', '#22A55B', '#E58A1F', '#7C5CDB', '#D9475A', '#0E7490', '#4F46E5', '#C2410C', '#0F766E', '#BE185D', '#475569'];
export function avatarFor(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const pick = <T,>(arr: T[], shift: number) => arr[(h >>> shift) % arr.length];
  return { skin: pick(SKIN, 0), hair: pick(HAIR, 5), shirt: pick(SHIRT, 10), style: (h >>> 15) % 5, glasses: (h >>> 20) % 6 === 0 };
}

export const initialsOf = (name = '') => name.split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase() || '?';

/** Notification categories for the live feed (colour + filter). */
export type FeedCat = 'joining' | 'activity' | 'inactivity' | 'browser' | 'security' | 'connectivity' | 'submission';
export function feedCategory(e: any): FeedCat {
  const t = e.type;
  if (['JOINED', 'SYSTEM_CHECK', 'STARTED'].includes(t)) return 'joining';
  if (['INACTIVITY', 'ACTIVITY_RESUMED'].includes(t)) return 'inactivity';
  if (['FULLSCREEN_EXIT', 'AUTO_SUBMIT', 'MULTIPLE_LOGIN', 'WATERMARK_TAMPER', 'FACE_MISSING', 'MULTIPLE_FACES'].includes(t) || e.severity === 'CRITICAL' || e.severity === 'HIGH') return 'security';
  if (['TAB_SWITCH', 'FOCUS_LOSS', 'CLIPBOARD', 'PAGE_RELOAD', 'HEAD_MOVEMENT', 'GAZE', 'CAMERA', 'AUDIO', 'SCREEN_SHARE_STOPPED', 'FULLSCREEN_RESTORED'].includes(t)) return 'browser';
  if (t === 'CONNECTION') return 'connectivity';
  if (t === 'SUBMITTED') return 'submission';
  return 'activity';
}
export const FEED_STYLE: Record<FeedCat, string> = {
  joining: 'border-l-[#06B6D4] bg-[#F2FBFD]',
  activity: 'border-l-[#22A55B] bg-white',
  inactivity: 'border-l-[#EAB308] bg-[#FFFCEF]',
  browser: 'border-l-[#F97316] bg-[#FFF7F0]',
  security: 'border-l-[#E02424] bg-[#FFF5F5]',
  connectivity: 'border-l-[#94A3B8] bg-[#F8FAFC]',
  submission: 'border-l-[#2563EB] bg-[#F4F8FF]',
};
export const FEED_FILTERS: [string, string, FeedCat[]][] = [
  ['all', 'All events', []],
  ['joining', 'Joining', ['joining']],
  ['inactivity', 'Inactivity', ['inactivity']],
  ['security', 'Security', ['security', 'browser']],
  ['connectivity', 'Connectivity', ['connectivity']],
  ['submission', 'Submissions', ['submission']],
];
