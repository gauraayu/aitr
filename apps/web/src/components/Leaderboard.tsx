'use client';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Trophy, Medal, Info } from 'lucide-react';
import { api, qs } from '@/lib/api';
import { Card, CardHeader, Empty, LoadingBlock, Select, Table, Tabs, cx } from '@/components/ui';

/** Gold / silver / bronze podium. Equal marks share a place, so a step can hold more than one name. */
export function LeaderboardPodium({ podium, valueKey = 'percentage', title }: { podium: any[]; valueKey?: 'percentage' | 'averagePercentage'; title?: string }) {
  const reduce = useReducedMotion();
  if (!podium?.length) return null;
  const at = (rank: number) => podium.filter((p) => p.rank === rank);
  // places by rank value; with ties (1,1,3) the second step is empty and the first holds two names
  const steps = [
    { place: 2, people: at(2), h: 'h-24', bg: 'from-[#E5E7EB] to-[#CBD5E1]', ring: 'ring-[#94A3B8]', label: 'Silver', icon: <Medal className="h-6 w-6 text-[#64748B]" /> },
    { place: 1, people: at(1), h: 'h-32', bg: 'from-[#FDE68A] to-[#F59E0B]', ring: 'ring-[#F59E0B]', label: 'Gold', icon: <Trophy className="h-8 w-8 text-[#B45309]" /> },
    { place: 3, people: at(3), h: 'h-16', bg: 'from-[#FED7AA] to-[#C2410C]/70', ring: 'ring-[#C2410C]', label: 'Bronze', icon: <Medal className="h-6 w-6 text-[#9A3412]" /> },
  ];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-gradient-to-b from-[#F0F9FF] to-white px-4 pb-0 pt-5" data-testid="podium">
      {title && <p className="mb-3 text-center text-sm font-bold text-indigo-navy">{title}</p>}
      {!reduce && <Confetti />}
      <div className="relative mx-auto flex max-w-xl items-end justify-center gap-3">
        {steps.map((s, i) => (
          <motion.div key={s.place} className="flex w-1/3 flex-col items-center" initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.15 * (i === 1 ? 0 : i + 1), type: 'spring', stiffness: 140, damping: 16 }}>
            {s.people.length ? (
              <>
                <motion.div animate={reduce || s.place !== 1 ? undefined : { rotate: [0, -6, 6, 0] }} transition={{ duration: 1.6, repeat: 1, delay: 0.6 }}>{s.icon}</motion.div>
                <div className={cx('mt-1 flex flex-wrap justify-center gap-x-2 gap-y-1', s.people.length > 1 && 'max-w-[180px]')}>
                  {s.people.slice(0, s.people.length > 3 ? 2 : 3).map((p) => (
                    <div key={p.studentId} className="text-center" data-testid={`podium-${s.place}`}>
                      <span className={cx('mx-auto flex items-center justify-center rounded-full bg-white font-bold text-indigo-navy shadow ring-2', s.people.length > 1 ? 'h-8 w-8 text-[11px]' : 'h-11 w-11 text-sm', s.ring)}>{String(p.name).split(/\s+/).map((x: string) => x[0]).slice(0, 2).join('')}</span>
                      <p className={cx('mt-0.5 max-w-[88px] truncate text-[11px] font-bold', p.isMe ? 'text-[#0E7490]' : 'text-indigo-navy')} title={p.name}>{p.name}{p.isMe ? ' (you)' : ''}</p>
                    </div>
                  ))}
                  {s.people.length > 3 && <p className="w-full text-[10px] font-semibold text-ink-muted">+{s.people.length - 2} more tied</p>}
                </div>
                <p className="text-[11px] text-ink-muted">{s.people[0].score != null ? `${s.people[0].score}/${s.people[0].maxScore} · ` : ''}{s.people[0][valueKey]}%{s.people.length > 1 ? ' each' : ''}</p>
              </>
            ) : <p className="mb-2 text-[11px] text-ink-muted">{s.place === 2 && at(1).length > 1 ? 'Tie for 1st' : '—'}</p>}
            <div className={cx('mt-2 flex w-full items-start justify-center rounded-t-xl bg-gradient-to-b pt-2 text-2xl font-extrabold text-white/90 shadow-inner', s.h, s.bg)}>{s.place}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Confetti() {
  const bits = Array.from({ length: 18 }, (_, i) => i);
  const colors = ['#F59E0B', '#06B6D4', '#373486', '#479C55', '#E02424'];
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {bits.map((i) => (
        <motion.span key={i} className="absolute h-2 w-1.5 rounded-sm" style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length] }} initial={{ y: -20, opacity: 0, rotate: 0 }} animate={{ y: 140, opacity: [0, 1, 1, 0], rotate: 180 + i * 20 }} transition={{ duration: 2.2, delay: (i % 6) * 0.12, ease: 'easeOut' }} />
      ))}
    </div>
  );
}

export function RankingTable({ rows, combined }: { rows: any[]; combined?: boolean }) {
  return (
    <Table compact rows={rows} rowKey={(r: any) => r.studentId} testId="ranking-table"
      cols={combined ? [
        { key: 'rank', label: 'Rank', render: (r: any) => <b>{r.rank}</b> },
        { key: 'name', label: 'Student', render: (r: any) => <span className={r.isMe ? 'font-bold text-[#0E7490]' : ''}>{r.name}{r.isMe ? ' (you)' : ''}</span> },
        { key: 'rollNumber', label: 'Roll No.' },
        { key: 'tests', label: 'Tests', align: 'right' },
        { key: 'averagePercentage', label: 'Average %', align: 'right', render: (r: any) => `${r.averagePercentage}%` },
      ] : [
        { key: 'rank', label: 'Rank', render: (r: any) => <b>{r.rank}</b> },
        { key: 'name', label: 'Student', render: (r: any) => <span className={r.isMe ? 'font-bold text-[#0E7490]' : ''}>{r.name}{r.isMe ? ' (you)' : ''}</span> },
        { key: 'rollNumber', label: 'Roll No.' },
        { key: 'score', label: 'Score', align: 'right', render: (r: any) => `${r.score} / ${r.maxScore}` },
        { key: 'percentage', label: '%', align: 'right', render: (r: any) => `${r.percentage}%` },
      ]} />
  );
}

/** Daily / weekly / monthly / all-time leaderboards with subject, group and coding filters. */
export function LeaderboardExplorer({ classes, initialClassroomId }: { classes?: any[]; initialClassroomId?: string }) {
  const [period, setPeriod] = useState('weekly');
  const [classroomId, setClassroomId] = useState(initialClassroomId ?? '');
  const [coding, setCoding] = useState(false);
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setD(null);
    setErr(null);
    api.get(`/leaderboard${qs({ period, classroomId: classroomId || undefined, coding: coding ? '1' : undefined })}`).then(setD).catch((e) => setErr(e.message));
  }, [period, classroomId, coding]);
  return (
    <Card>
      <CardHeader title="Leaderboard" icon={<Trophy className="h-4 w-4" />} subtitle="Published results only · marks only — monitoring flags never change rank" actions={
        <div className="flex flex-wrap items-center gap-2">
          {classes && <Select className="h-8 w-56 text-xs" value={classroomId} onChange={(e) => setClassroomId(e.target.value)} aria-label="Academic group"><option value="">All my groups</option>{classes.map((c) => <option key={c._id} value={c._id}>{c.name} — {c.subject}</option>)}</Select>}
          <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={coding} onChange={(e) => setCoding(e.target.checked)} /> Coding only</label>
        </div>
      } />
      <div className="px-5 pt-3"><Tabs value={period} onChange={setPeriod} tabs={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'all', label: 'All time' }]} /></div>
      <div className="space-y-4 p-5">
        {err ? <p className="text-sm text-bad">{err}</p> : !d ? <LoadingBlock /> : !d.ranking.length ? <Empty title="No published results in this period" text="Rankings appear automatically after results are published." /> : (
          <>
            <LeaderboardPodium podium={d.podium} valueKey="averagePercentage" title={`Top 3 — ${period === 'all' ? 'all time' : period}`} />
            <p className="flex items-start gap-1.5 text-[11px] text-ink-muted"><Info className="mt-0.5 h-3 w-3 shrink-0" />{d.rule}</p>
            <RankingTable rows={d.ranking} combined />
          </>
        )}
      </div>
    </Card>
  );
}

/** Assessment-wise leaderboard (used on result pages). */
export function AssessmentLeaderboard({ assessmentId, compact }: { assessmentId: string; compact?: boolean }) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.get(`/leaderboard/assessment/${assessmentId}`).then(setD).catch((e) => setErr(e.message)); }, [assessmentId]);
  if (err) return <p className="rounded-lg bg-ink-bg p-3 text-xs text-ink-muted">{err}</p>;
  if (!d) return <LoadingBlock rows={2} />;
  if (!d.ranking.length) return <p className="rounded-lg bg-ink-bg p-3 text-xs text-ink-muted">The leaderboard appears once results are evaluated{d.pendingEvaluations ? ` (${d.pendingEvaluations} still pending)` : ''}.</p>;
  return (
    <div className="space-y-3">
      <LeaderboardPodium podium={d.podium} title="Top 3" />
      <p className="text-[11px] text-ink-muted">{d.tiePolicy}{d.pendingEvaluations ? ` · ${d.pendingEvaluations} evaluation(s) pending are not ranked yet.` : ''}</p>
      {!compact && <RankingTable rows={d.ranking} />}
    </div>
  );
}
