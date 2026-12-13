'use client';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Flag } from 'lucide-react';
import { avatarFor, deskStatus, DESK_META, initialsOf, type DeskKey } from './hallStatus';

/* ================================================================== */
/* SVG building blocks                                                 */
/* ================================================================== */

function Hair({ style, color }: { style: number; color: string }) {
  switch (style) {
    case 1: // long hair falling to the shoulders
      return (
        <>
          <path d="M38 24 C37 11 63 11 62 24 L63 38 C60 36 59 30 58 26 C55 20 45 20 42 26 C41 30 40 36 37 38 Z" fill={color} />
          <path d="M40 18 C44 12 56 12 60 18 C56 16 44 16 40 18 Z" fill={color} />
        </>
      );
    case 2: // bun
      return (
        <>
          <circle cx="50" cy="10.5" r="4.5" fill={color} />
          <path d="M39.5 23 C39 13 61 13 60.5 23 C58 18 42 18 39.5 23 Z" fill={color} />
        </>
      );
    case 3: // curly
      return <path d="M39 23 C36 19 39 13 43 14 C44 10 50 10 52 12.5 C55 10 61 12 60 16 C63 18 62 22 61 24 C58 18 42 18 39 23 Z" fill={color} />;
    case 4: // side parting
      return <path d="M39.5 24 C38 13 61 11 60.5 22 C57 17 50 16.5 45 18.5 C43 19.5 41 21 39.5 24 Z" fill={color} />;
    default: // short
      return <path d="M39.5 22.5 C39 13.5 61 13.5 60.5 22.5 C57 18.5 43 18.5 39.5 22.5 Z" fill={color} />;
  }
}

/** Illustrated student behind a desk; the laptop lid faces the teacher and carries the student's initials. */
export function StudentFigure({ seed, initials, state }: { seed: string; initials: string; state: DeskKey }) {
  const av = avatarFor(seed);
  const closed = state === 'submitted' || state === 'auto';
  const headDown = state === 'inactive';
  const lid = state === 'check' ? '#BDEFF7' : state === 'fullscreen' ? '#FCD5D5' : state === 'tab' ? '#FFE2C7' : '#D9DEE7';
  return (
    <g>
      {/* chair back */}
      <rect x="31" y="15" width="38" height="36" rx="7" fill="#5B4636" />
      <rect x="34" y="18" width="32" height="30" rx="5" fill="#6E5642" />
      {/* torso + arms */}
      <path d="M33 56 C33 42 39 36 50 36 C61 36 67 42 67 56 Z" fill={av.shirt} />
      <path d="M46 36 L50 41 L54 36 Z" fill="#fff" opacity="0.85" />
      {/* head */}
      <g transform={headDown ? 'translate(0 3) rotate(10 50 30)' : undefined}>
        <rect x="47" y="30" width="6" height="6" rx="2" fill={av.skin} />
        <ellipse cx="50" cy="23.5" rx="9.6" ry="10.4" fill={av.skin} />
        <Hair style={av.style} color={av.hair} />
        {av.glasses ? (
          <g stroke="#1F2937" strokeWidth="0.9" fill="none">
            <circle cx="46.2" cy="25" r="2.4" /><circle cx="53.8" cy="25" r="2.4" /><path d="M48.6 25h2.8" />
          </g>
        ) : (
          <>
            <circle cx="46.4" cy="25.2" r="0.95" fill="#1F2937" />
            <circle cx="53.6" cy="25.2" r="0.95" fill="#1F2937" />
          </>
        )}
        <path d={headDown ? 'M47.5 29.6 Q50 29 52.5 29.6' : 'M47.4 29 Q50 30.6 52.6 29'} stroke="#9A4E3A" strokeWidth="0.9" fill="none" strokeLinecap="round" />
      </g>
      {/* desk */}
      <rect x="5" y="54" width="90" height="7" rx="2" fill="#C98E55" />
      <rect x="5" y="54" width="90" height="2" rx="1" fill="#DDA66E" />
      <rect x="7" y="61" width="86" height="12" rx="1.5" fill="#B27542" />
      <path d="M12 64h30M58 66h28M20 69h24" stroke="#9C6436" strokeWidth="0.7" opacity="0.6" />
      <rect x="9" y="73" width="4" height="7" rx="1" fill="#8E5A30" />
      <rect x="87" y="73" width="4" height="7" rx="1" fill="#8E5A30" />
      {/* laptop */}
      {closed ? (
        <g>
          <rect x="31" y="50.5" width="38" height="4" rx="1.4" fill="#9AA3B2" />
          <rect x="31" y="50.5" width="38" height="1.4" rx="0.7" fill="#C4CBD6" />
        </g>
      ) : (
        <g>
          <path d="M33 37 H67 L68.5 53 H31.5 Z" fill={lid} stroke="#9AA3B2" strokeWidth="0.8" />
          <text x="50" y="47.6" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#475569" fontFamily="Inter, sans-serif">{initials}</text>
          <rect x="29" y="52.6" width="42" height="2.6" rx="1.2" fill="#8C95A5" />
        </g>
      )}
    </g>
  );
}

export function EmptyDeskFigure() {
  return (
    <g opacity="0.75">
      <rect x="31" y="15" width="38" height="36" rx="7" fill="#9C8A7B" />
      <rect x="34" y="18" width="32" height="30" rx="5" fill="#AE9C8C" />
      <rect x="5" y="54" width="90" height="7" rx="2" fill="#D6B08A" />
      <rect x="7" y="61" width="86" height="12" rx="1.5" fill="#C69C72" />
      <rect x="9" y="73" width="4" height="7" rx="1" fill="#A98159" />
      <rect x="87" y="73" width="4" height="7" rx="1" fill="#A98159" />
    </g>
  );
}

/** Teacher seated at the front desk with a monitor (LIVE), books and a plant. */
export function TeacherDesk({ name, designation, live }: { name?: string; designation?: string; live: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col items-center" data-testid="teacher-desk">
      <svg viewBox="0 0 220 104" className="h-[132px] w-[280px]" role="img" aria-label={`Teacher's desk, ${name ?? 'teacher'}`}>
        {/* chair */}
        <rect x="88" y="6" width="44" height="40" rx="9" fill="#2E2A63" />
        {/* teacher */}
        <path d="M86 66 C86 46 95 39 110 39 C125 39 134 46 134 66 Z" fill="#373486" />
        <path d="M104 39 L110 47 L116 39 Z" fill="#fff" />
        <rect x="106.5" y="33" width="7" height="7" rx="2" fill="#E2AC82" />
        <ellipse cx="110" cy="24" rx="11" ry="12" fill="#E8B48A" />
        <path d="M98.6 22.5 C98 11 122 10 121.4 22.5 C118 16.5 102 16.5 98.6 22.5 Z" fill="#2B211B" />
        <circle cx="105.8" cy="25.5" r="1.1" fill="#1F2937" /><circle cx="114.2" cy="25.5" r="1.1" fill="#1F2937" />
        <path d="M106.8 30 Q110 31.8 113.2 30" stroke="#9A4E3A" strokeWidth="1" fill="none" strokeLinecap="round" />
        {/* desk */}
        <rect x="14" y="62" width="192" height="10" rx="3" fill="#A86D3B" />
        <rect x="14" y="62" width="192" height="3" rx="1.5" fill="#C98E55" />
        <rect x="20" y="72" width="180" height="24" rx="2" fill="#8F5A2E" />
        <rect x="26" y="76" width="56" height="16" rx="1.5" fill="#9E6634" /><rect x="138" y="76" width="56" height="16" rx="1.5" fill="#9E6634" />
        <circle cx="54" cy="84" r="1.6" fill="#E6C08F" /><circle cx="166" cy="84" r="1.6" fill="#E6C08F" />
        {/* monitor facing the class */}
        <rect x="90" y="42" width="40" height="20" rx="2" fill="#1F2A44" />
        <rect x="92" y="44" width="36" height="16" rx="1.4" fill="#2C3B5E" />
        <rect x="106" y="62" width="8" height="3" fill="#475569" />
        <circle cx="101" cy="52" r="2.2" fill={live ? '#EF4444' : '#94A3B8'}>{live && !reduce && <animate attributeName="opacity" values="1;0.35;1" dur="1.6s" repeatCount="indefinite" />}</circle>
        <text x="114" y="54.4" textAnchor="middle" fontSize={live ? 7 : 5.6} fontWeight="800" fill="#fff" fontFamily="Inter, sans-serif">{live ? 'LIVE' : 'READY'}</text>
        {/* books */}
        <rect x="34" y="52" width="26" height="4.5" rx="1" fill="#2563EB" /><rect x="36" y="47.5" width="23" height="4.5" rx="1" fill="#E02424" /><rect x="33" y="43" width="25" height="4.5" rx="1" fill="#479C55" />
        {/* plant */}
        <path d="M168 52 h14 l-2 10 h-10 z" fill="#C2410C" />
        <path d="M175 52 C168 44 166 38 170 34 C173 40 174 46 175 52 C176 44 179 38 184 36 C185 43 180 48 175 52 Z" fill="#3E9A4F" />
        <path d="M175 52 C171 47 164 46 161 42 C167 41 172 45 175 52 Z" fill="#5DB86B" />
      </svg>
      <p className="-mt-0.5 rounded-md bg-white/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-indigo-navy shadow-sm">
        Teacher&apos;s desk · {name ?? 'Teacher'}{designation ? ` · ${designation}` : ''}
      </p>
    </div>
  );
}

/** Green board at the front of the room — text comes from the real assessment. */
export function ClassroomBoard({ text }: { text: string }) {
  return (
    <div className="mx-auto w-full max-w-[760px] rounded-lg border-[5px] border-[#8B5A2B] bg-[#24563A] px-5 py-2.5 shadow-[inset_0_0_24px_rgba(0,0,0,0.35),0_4px_10px_rgba(0,0,0,0.12)]" data-testid="classroom-board">
      <p className="truncate text-center font-mono text-[13px] font-semibold tracking-wide text-[#F3F7EE]" style={{ textShadow: '0 0 1px rgba(255,255,255,0.4)' }}>{text}</p>
    </div>
  );
}

/* ================================================================== */
/* Seats                                                               */
/* ================================================================== */

type SeatProps = { seat: number; row?: any; stKey?: DeskKey; stTag?: string; dimmed: boolean; highlighted: boolean; justJoined: boolean; onOpen?: (attemptId: string) => void };

/** One desk. Each seat is its own memoised component so large halls stay smooth. */
export const StudentSeat = memo(function StudentSeat({ seat, row, stKey, stTag, dimmed, highlighted, justJoined, onOpen }: SeatProps) {
  const reduce = useReducedMotion();
  if (!row) {
    return (
      <div className={`relative flex h-[112px] w-[88px] flex-col items-center justify-start pt-0.5 transition-opacity ${dimmed ? 'opacity-30' : ''}`} data-testid={`seat-${seat}`} data-state="empty" title={`Seat ${seat}: empty`}>
        <span className="absolute left-1 top-0 text-[9px] font-semibold text-[#94A3B8]">{seat}</span>
        <svg viewBox="0 0 100 82" className="h-[62px] w-[76px]" aria-hidden><EmptyDeskFigure /></svg>
        <p className="text-[10px] font-medium text-[#94A3B8]">Empty seat</p>
      </div>
    );
  }
  const st = { key: stKey ?? 'active', tag: stTag ?? '' } as { key: DeskKey; tag: string };
  const meta = DESK_META[st.key];
  const flags = row.counters?.flags ?? 0;
  const offline = st.key === 'offline';
  const glow = st.key === 'fullscreen' ? 'shadow-[0_0_0_2px_#E02424,0_0_18px_rgba(224,36,36,0.45)]' : st.key === 'tab' ? 'shadow-[0_0_0_2px_#FB923C,0_0_16px_rgba(249,115,22,0.4)]' : justJoined ? 'shadow-[0_0_0_2px_#22D3EE,0_0_18px_rgba(6,182,212,0.45)]' : st.key === 'inactive' ? 'shadow-[0_0_0_1.5px_#FACC15]' : st.key === 'check' ? 'shadow-[0_0_0_1.5px_#67E8F9]' : '';
  return (
    <motion.button
      type="button"
      layout={false}
      initial={reduce ? false : { opacity: 0, y: -26, scale: 0.85 }}
      animate={{ opacity: dimmed ? 0.3 : 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 160, damping: 18 }}
      onClick={() => onOpen?.(row.attemptId)}
      className={`group relative flex h-[112px] w-[88px] flex-col items-center justify-start overflow-hidden rounded-xl px-0.5 pb-1 pt-0.5 text-center outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-indigo ${glow} ${highlighted ? 'bg-[#E0F2FE]/80' : 'hover:bg-white/70'}`}
      data-testid={`seat-${seat}`}
      data-state={st.key}
      data-roll={row.rollNumber}
      aria-label={`Seat ${seat}: ${row.name}, ${row.rollNumber}. Status ${meta.label}: ${st.tag}. ${flags} flags. Open monitoring panel.`}
      title={`${row.name} · ${row.rollNumber}\n${meta.label} — ${st.tag}${flags ? `\n${flags} flag(s) for review` : ''}`}
    >
      <span className="absolute left-1 top-0.5 text-[9px] font-semibold text-[#64748B]">{seat}</span>
      <span className={`absolute right-1.5 top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${meta.dot} ${st.key === 'fullscreen' && !reduce ? 'animate-pulse' : ''}`} aria-hidden />
      {flags > 0 && (
        <span className="absolute right-0 top-4 flex items-center gap-0.5 rounded-full bg-[#E02424] px-1 text-[9px] font-bold leading-[14px] text-white" data-testid="seat-flags"><Flag className="h-2 w-2" />{flags}</span>
      )}
      <svg viewBox="0 0 100 82" className={`h-[62px] w-[76px] ${offline ? 'opacity-55 grayscale' : ''}`} aria-hidden>
        <StudentFigure seed={String(row.rollNumber ?? row.studentId)} initials={initialsOf(row.name)} state={st.key} />
      </svg>
      <AnimatePresence mode="wait">
        <motion.span key={st.key + (justJoined ? 'j' : '')} initial={reduce ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} className={`-mt-1 rounded-full px-1.5 text-[9px] font-semibold leading-[15px] ${justJoined && st.key !== 'fullscreen' ? 'bg-[#E0F7FB] text-[#0E7490]' : meta.tag}`} data-testid="seat-tag">
          {justJoined && ['check', 'active'].includes(st.key) ? 'Just joined' : st.tag}
        </motion.span>
      </AnimatePresence>
      <span className="mt-0.5 w-full truncate px-0.5 text-[10.5px] font-semibold leading-tight text-indigo-navy" data-testid="seat-name">{row.name}</span>
      <span className="font-mono text-[9px] leading-tight text-[#64748B]">{row.rollNumber}</span>
    </motion.button>
  );
});

/* ================================================================== */
/* The hall                                                            */
/* ================================================================== */

export type HallProps = {
  rows: any[];
  capacity: number;
  now: number;
  boardText: string;
  teacherName?: string;
  teacherDesignation?: string;
  live: boolean;
  zoom: number;
  statusFilter: DeskKey | null;
  search: string;
  onOpen: (attemptId: string) => void;
  compact?: boolean;
  /** Browser full-screen: fit the whole hall (width and height) to the screen. */
  fullscreen?: boolean;
};

/** Seats in join order: the first student to join takes seat 1. A reconnecting student keeps the same attempt, so the same seat. */
export function seatRows(rows: any[]) {
  return [...rows].filter((r) => r.status !== 'REMOVED').sort((a, b) => new Date(a.joinedAt ?? 0).getTime() - new Date(b.joinedAt ?? 0).getTime() || String(a.attemptId).localeCompare(String(b.attemptId)));
}

export function VirtualClassroom({ rows, capacity, now, boardText, teacherName, teacherDesignation, live, zoom, statusFilter, search, onOpen, compact, fullscreen }: HallProps) {
  const seated = useMemo(() => seatRows(rows), [rows]);
  const total = Math.max(capacity, seated.length);
  const perRow = total <= 8 ? total : 10;
  const half = Math.ceil(perRow / 2);
  const rowCount = Math.max(1, Math.ceil(total / perRow));
  const q = search.trim().toLowerCase();
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);
  const [fit, setFit] = useState(1);
  const needed = perRow * 88 + Math.max(0, perRow - 2) * 4 + 64 + 56;
  useEffect(() => {
    const el = outer.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const byWidth = (el.clientWidth - 4) / needed;
      if (!fullscreen || !inner.current) return setFit(Math.min(1, byWidth));
      // full screen: the natural (unscaled) height of the hall decides too, so every bench is visible at once
      const naturalH = inner.current.getBoundingClientRect().height / (scaleRef.current || 1);
      setFit(Math.min(1.6, byWidth, (el.clientHeight - 8) / naturalH));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [needed, fullscreen, rowCount]);
  const scale = Math.max(0.3, zoom * fit);
  scaleRef.current = scale;
  const newest = useMemo(() => {
    const live = seated.filter((r) => !['SUBMITTED', 'AUTO_SUBMITTED'].includes(r.status));
    const last = live.length ? live[live.length - 1] : null;
    return last && now - new Date(last.joinedAt ?? 0).getTime() < 12_000 ? last.attemptId : null;
  }, [seated, now]);

  const seatEl = (i: number) => {
    const r = seated[i];
    const ds = r ? deskStatus(r, now) : null;
    const st = ds ? ds.key : 'empty';
    const matchesFilter = !statusFilter || st === statusFilter || (statusFilter === 'fullscreen' && st === 'locked');
    const matchesSearch = !q || (r && (String(r.name).toLowerCase().includes(q) || String(r.rollNumber).toLowerCase().includes(q)));
    return <StudentSeat key={r?.attemptId ?? `empty-${i}`} seat={i + 1} row={r} stKey={ds?.key} stTag={ds?.tag} dimmed={!matchesFilter || (!!q && !matchesSearch)} highlighted={!!q && !!matchesSearch && !!r} justJoined={!!r && r.attemptId === newest} onOpen={onOpen} />;
  };

  return (
    <div ref={outer} className="hall-floor relative overflow-auto rounded-2xl border border-[#E2DCCD] bg-[#F7F3EA]" data-testid="virtual-classroom" style={compact ? { overflow: 'hidden' } : fullscreen ? { flex: '1 1 0%', minHeight: 0 } : { maxHeight: 'calc(100vh - 260px)', minHeight: 520 }}>
      <div
        ref={inner}
        className="px-6 pb-8 pt-5"
        style={{
          zoom: scale, // CSS zoom scales layout too, so no empty space or sideways shift
          width: 'max-content',
          minWidth: '100%',
          backgroundImage: 'linear-gradient(var(--hall-grid) 1px, transparent 1px), linear-gradient(90deg, var(--hall-grid) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      >
        <ClassroomBoard text={boardText} />
        <div className="mt-3 flex justify-center"><TeacherDesk name={teacherName} designation={teacherDesignation} live={live} /></div>
        <div className="mx-auto mt-6 w-fit space-y-3" data-testid="seat-grid" data-capacity={total}>
          {Array.from({ length: rowCount }, (_, ri) => {
            const start = ri * perRow;
            const left = Array.from({ length: Math.min(half, Math.max(0, total - start)) }, (_, k) => start + k);
            const right = Array.from({ length: Math.max(0, Math.min(perRow - half, total - start - half)) }, (_, k) => start + half + k);
            return (
              <div key={ri} className="flex items-start gap-1" data-testid="seat-row">
                <div className="flex gap-1">{left.map(seatEl)}</div>
                <div className="hall-aisle mx-3 flex w-10 justify-center self-stretch bg-[#EFE7D6]/80" aria-hidden title="Aisle"><span className="w-0 border-l-2 border-dashed border-[#D9CDB4]" /></div>
                <div className="flex gap-1">{right.map(seatEl)}</div>
              </div>
            );
          })}
        </div>
        {!compact && <p className="hall-note mt-5 text-center text-[10px] text-[#8A7F6B]">Digital seats show who joined and their live exam status. They are a monitoring view, not a verified physical seating plan.</p>}
      </div>
    </div>
  );
}
