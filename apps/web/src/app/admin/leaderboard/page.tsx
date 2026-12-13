'use client';
import { PageHeader } from '@/components/ui';
import { LeaderboardExplorer } from '@/components/Leaderboard';
import { useApi } from '@/lib/useApi';

export default function Page() {
  const { data: classes } = useApi<any[]>('/classrooms');
  return (
    <div className="space-y-5">
      <PageHeader title="Institutional Leaderboards" subtitle="Daily, weekly, monthly, subject-wise, group-wise and coding rankings from published results." />
      <LeaderboardExplorer classes={classes ?? undefined} />
    </div>
  );
}
