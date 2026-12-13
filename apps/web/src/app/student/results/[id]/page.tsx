'use client';
/* eslint-disable @next/next/no-img-element */
import { useParams } from 'next/navigation';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardHeader, ErrorBox, LoadingBlock, PageHeader, Badge } from '@/components/ui';
import { AssessmentLeaderboard } from '@/components/Leaderboard';
import { useApi } from '@/lib/useApi';
import { fmtDur, TYPE_LABEL } from '@/lib/format';
export default function Result() {
  const { id } = useParams<{ id: string }>();
  const { data: d, error, loading, reload } = useApi<any>(`/exam/my/results/${id}`);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading || !d) return <LoadingBlock rows={8} />;
  const show = (v: any) => v == null ? <span className="text-ink-muted">Not answered</span> : typeof v === 'object' && !Array.isArray(v) ? <pre className="max-h-48 overflow-auto rounded bg-ink-bg p-2 text-xs">{v.source}</pre> : Array.isArray(v) ? v.join(' | ') : String(v);
  return (
    <>
      <PageHeader title={d.assessment.title} subtitle={d.assessment.subject} actions={<div className="text-right"><p className="text-3xl font-bold text-indigo" data-testid="result-score">{d.score} / {d.maxScore}</p>{d.passed !== undefined && <Badge tone={d.passed ? 'green' : 'red'}>{d.passed ? 'Passed' : 'Below passing marks'}</Badge>}</div>} />
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <Card className="p-4"><p className="text-xs text-ink-muted">Academic grade (from marks)</p><p className="text-3xl font-extrabold text-indigo-navy" data-testid="academic-grade">{d.academicGrade ?? '—'}</p></Card>
        <Card className="p-4"><p className="text-xs text-ink-muted">Engagement grade (separate — never changes marks)</p><p className="text-3xl font-extrabold text-[#0E7490]" data-testid="engagement-grade">{d.engagement?.grade ?? '—'}</p>{d.engagement && <p className="text-[11px] text-ink-muted">Score {d.engagement.score}/100 · completion, questions tried, active time, reviewed incidents, warnings</p>}</Card>
        <Card className="p-4 text-sm">{d.evaluationPending ? <p className="font-semibold text-amber-700" data-testid="eval-pending">Evaluation Pending — Teacher Review Required.</p> : <p className="text-ink-muted">All answers evaluated.</p>}{d.keysHidden && <p className="mt-1 text-xs text-ink-muted" data-testid="keys-hidden">Correct answers and explanations appear after the examination ends for everyone.</p>}</Card>
      </div>
      {d.feedback && <Card className="mb-4 p-4 text-sm"><b>Teacher feedback:</b> {d.feedback}</Card>}
      {d.assessment.id && <Card className="mb-4"><CardHeader title="Leaderboard" subtitle="Published marks only" /><div className="p-4"><AssessmentLeaderboard assessmentId={d.assessment.id} compact /></div></Card>}
      <div className="space-y-3">{d.questions.map((q: any) => (
        <Card key={q.index} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs text-ink-muted">Q{q.index + 1} · {TYPE_LABEL[q.type]} · time {fmtDur(q.timeSpentSec)}</p><p className="mt-1 font-medium">{q.title}</p>{q.imageUrl && <img src={q.imageUrl} alt="" className="mt-2 max-h-40 rounded border" />}</div>
            <span className="flex items-center gap-1 font-semibold">{q.isCorrect === true ? <CheckCircle2 className="h-4 w-4 text-gog" /> : q.isCorrect === false ? <XCircle className="h-4 w-4 text-bad" /> : null}{q.marksAwarded}/{q.marks}</span>
          </div>
          <div className="mt-2 grid gap-3 text-sm md:grid-cols-2"><div><p className="text-xs text-ink-muted">Your answer</p>{show(q.yourAnswer)}</div><div><p className="text-xs text-ink-muted">Correct answer</p>{q.testSummary ? `${q.testSummary.passed}/${q.testSummary.total} test cases passed` : Array.isArray(q.correctAnswer) ? q.correctAnswer.join(' | ') : String(q.correctAnswer ?? '—')}</div></div>
          {q.explanation && <p className="mt-2 text-xs text-ink-muted">Explanation: {q.explanation}</p>}
          {q.feedback && <p className="mt-1 text-xs text-indigo">Feedback: {q.feedback}</p>}
        </Card>
      ))}</div>
    </>
  );
}
