'use client';
import { useState } from 'react';
import { Trophy } from 'lucide-react';
import { Card, CardHeader, PageHeader, Select, Empty } from '@/components/ui';
import { LeaderboardExplorer, AssessmentLeaderboard } from '@/components/Leaderboard';
import { useApi } from '@/lib/useApi';

export default function Page() {
  const { data: classes } = useApi<any[]>('/exam/my/classrooms');
  const { data: dash } = useApi<any>('/exam/my/dashboard');
  const published = (dash?.completed ?? []).filter((c: any) => c.resultPublished);
  const [sel, setSel] = useState('');
  const chosen = published.find((c: any) => c.assessment?._id === sel) ?? published[0];
  return (
    <div className="space-y-5">
      <PageHeader title="Leaderboard" subtitle="Rankings use published marks only. Equal marks share a rank." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="My assessments" icon={<Trophy className="h-4 w-4" />} actions={published.length ? <Select className="h-8 w-64 text-xs" value={chosen?.assessment?._id ?? ''} onChange={(e) => setSel(e.target.value)} aria-label="Assessment">{published.map((c: any) => <option key={c.id} value={c.assessment?._id}>{c.assessment?.title}</option>)}</Select> : null} />
          <div className="p-5">{chosen ? <AssessmentLeaderboard key={chosen.assessment._id} assessmentId={chosen.assessment._id} /> : <Empty title="No published results yet" text="Your rank appears here after your teacher publishes results." />}</div>
        </Card>
        <LeaderboardExplorer classes={classes?.map((c: any) => ({ _id: c._id, name: c.name, subject: c.subject })) ?? undefined} />
      </div>
    </div>
  );
}
