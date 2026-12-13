'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Trophy } from 'lucide-react';
import { Card, CardHeader, PageHeader, Select, Toggle, useToast, Empty } from '@/components/ui';
import { LeaderboardExplorer, AssessmentLeaderboard } from '@/components/Leaderboard';
import { useApi } from '@/lib/useApi';
import { api } from '@/lib/api';

function Inner() {
  const params = useSearchParams();
  const toast = useToast();
  const { data: classes } = useApi<any[]>('/classrooms');
  const { data: assessments, reload } = useApi<any[]>('/assessments?status=ENDED,LIVE');
  const [sel, setSel] = useState('');
  const chosen = assessments?.find((a) => a._id === (sel || assessments?.[0]?._id));
  const setLb = async (patch: any) => {
    try { await api.patch(`/leaderboard/assessment/${chosen._id}/settings`, patch); toast('Leaderboard setting saved'); reload(); } catch (e: any) { toast(e.message, 'error'); }
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Leaderboard" subtitle="Top 3 podium and rankings, made automatically from evaluated marks. Monitoring flags never change rank." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Assessment-wise leaderboard" icon={<Trophy className="h-4 w-4" />} actions={assessments?.length ? <Select className="h-8 w-64 text-xs" value={chosen?._id ?? ''} onChange={(e) => setSel(e.target.value)} aria-label="Assessment">{assessments.map((a) => <option key={a._id} value={a._id}>{a.title}</option>)}</Select> : null} />
          <div className="space-y-3 p-5">
            {!chosen ? <Empty title="No completed assessments yet" text="The podium appears after an assessment is evaluated." /> : (
              <>
                <AssessmentLeaderboard key={chosen._id} assessmentId={chosen._id} />
                <div className="rounded-lg border border-ink-line p-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">What students see</p>
                  <Toggle checked={chosen.leaderboard?.enabled !== false} onChange={(v) => setLb({ enabled: v })} label="Show rankings to students (after results are published)" />
                  <Toggle checked={!!chosen.leaderboard?.anonymise} onChange={(v) => setLb({ anonymise: v })} label="Anonymise other students' names" />
                  <Toggle checked={!!chosen.leaderboard?.tieBreakByTime} onChange={(v) => setLb({ tieBreakByTime: v })} label="Break ties by less time taken" />
                </div>
              </>
            )}
          </div>
        </Card>
        <LeaderboardExplorer classes={classes ?? undefined} initialClassroomId={params.get('classroomId') ?? undefined} />
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
