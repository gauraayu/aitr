'use client';
import { useState } from 'react';
import { Card, CardHeader, Field, Input, Select, Stat, LoadingBlock, ErrorBox } from './ui';
import { BarsChart, LinesChart, Heat } from './Charts';
import { useApi } from '@/lib/useApi';
import { qs } from '@/lib/api';
import { fmtDur, pct } from '@/lib/format';

export function AnalyticsView({ admin }: { admin?: boolean }) {
  const [f, setF] = useState<any>({ period: 'semester', from: '', to: '', classroomId: '', kind: '', branch: '', semester: '', section: '', subject: '', departmentId: '', teacherId: '' });
  const { data: classes } = useApi<any[]>('/classrooms');
  const { data: depts } = useApi<any[]>(admin ? '/admin/departments' : null);
  const { data: teachers } = useApi<any>(admin ? '/admin/users?role=TEACHER&limit=200' : null);
  const { data: d, error, loading, reload } = useApi<any>(`/reports/analytics${qs(f)}`);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const m = d?.metrics;
  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-8">
          <Field label="Period"><Select value={f.period} onChange={set('period')}><option value="weekly">This week</option><option value="monthly">This month</option><option value="semester">Semester</option><option value="custom">Custom</option></Select></Field>
          {f.period === 'custom' && <><Field label="From"><Input type="date" value={f.from} onChange={set('from')} /></Field><Field label="To"><Input type="date" value={f.to} onChange={set('to')} /></Field></>}
          {admin && <Field label="Department"><Select value={f.departmentId} onChange={set('departmentId')}><option value="">All</option>{depts?.map((x) => <option key={x._id} value={x._id}>{x.code}</option>)}</Select></Field>}
          {admin && <Field label="Teacher"><Select value={f.teacherId} onChange={set('teacherId')}><option value="">All</option>{teachers?.items?.map((t: any) => <option key={t._id} value={t._id}>{t.name}</option>)}</Select></Field>}
          <Field label="Classroom"><Select value={f.classroomId} onChange={set('classroomId')}><option value="">All</option>{classes?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select></Field>
          <Field label="Branch"><Input value={f.branch} onChange={set('branch')} /></Field>
          <Field label="Semester"><Input value={f.semester} onChange={set('semester')} /></Field>
          <Field label="Section"><Input value={f.section} onChange={set('section')} /></Field>
          <Field label="Subject"><Input value={f.subject} onChange={set('subject')} /></Field>
          <Field label="Assessment type"><Select value={f.kind} onChange={set('kind')}><option value="">All</option>{['QUICK', 'DAILY', 'WEEKLY', 'TOPIC', 'PRACTICAL', 'INTERNAL', 'PRACTICE', 'SEMESTER', 'CODING'].map((k) => <option key={k}>{k}</option>)}</Select></Field>
        </div>
      </Card>
      {error ? <ErrorBox error={error} onRetry={reload} /> : loading || !d ? <LoadingBlock rows={10} /> : (
        <>
          <div>
            <p className="mb-2 text-sm font-semibold text-indigo-navy">Academic</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Stat label="Total Classes Conducted" value={m.totalClasses} /><Stat label="Total Tests Conducted" value={m.totalTests} /><Stat label="Total Students" value={m.totalStudents} /><Stat label="Average Participation" value={pct(m.averageParticipation)} tone="green" /><Stat label="Average Marks" value={pct(m.averageMarks)} tone="green" />
              <Stat label="Highest Marks" value={pct(m.highestMarks)} tone="blue" /><Stat label="Lowest Marks" value={pct(m.lowestMarks)} tone="amber" /><Stat label="Passing Percentage" value={pct(m.passingPercentage)} /><Stat label="Question Attempt %" value={pct(m.questionAttemptPct)} /><Stat label="Coding Success" value={pct(m.codingSuccessPct)} />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-indigo-navy">Proctoring (review indicators — never used to change marks)</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5 xl:grid-cols-7">
              <Stat label="Total Flags" value={m.totalFlags} tone="red" /><Stat label="Students Flagged" value={m.studentsFlagged} tone="red" /><Stat label="Inactivity Duration" value={fmtDur(m.totalInactivitySec)} tone="amber" /><Stat label="Tab Switches" value={m.tabSwitches} tone="amber" /><Stat label="Full-Screen Exits" value={m.fullscreenExits} tone="amber" /><Stat label="Copy-Paste Attempts" value={m.copyPasteAttempts} tone="amber" /><Stat label="Automatic Submissions" value={m.automaticSubmissions} tone="purple" />
              <Stat label="Head Movement Alerts" value={m.headMovementAlerts} tone="gray" /><Stat label="Eye Gaze Alerts" value={m.eyeGazeAlerts} tone="gray" /><Stat label="Face Missing Alerts" value={m.faceMissingAlerts} tone="gray" /><Stat label="Multiple Face Alerts" value={m.multipleFaceAlerts} tone="gray" /><Stat label="Audio Alerts" value={m.audioAlerts} tone="gray" /><Stat label="Teacher Warnings" value={m.teacherWarnings} tone="gray" />
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><CardHeader title="Weekly academic performance" /><div className="p-4"><LinesChart data={d.charts.weeklyPerformance} x="week" lines={[{ key: 'averagePct', name: 'Average %' }]} unit="%" /></div></Card>
            <Card><CardHeader title="Classroom comparison" /><div className="p-4"><BarsChart data={d.charts.classroomComparison} x="classroom" bars={[{ key: 'averagePct', name: 'Average %' }]} unit="%" /></div></Card>
            <Card><CardHeader title="Assessment comparison" /><div className="p-4"><BarsChart data={d.charts.assessmentComparison.map((x: any) => ({ ...x, assessment: x.assessment.slice(0, 18) }))} x="assessment" bars={[{ key: 'averagePct', name: 'Average %' }, { key: 'participation', name: 'Submissions', color: '#479C55' }]} /></div></Card>
            <Card><CardHeader title="Proctoring incident breakdown" /><div className="p-4"><BarsChart data={d.charts.incidentBreakdown.map((x: any) => ({ ...x, type: x.type.replace(/_/g, ' ').toLowerCase() }))} x="type" bars={[{ key: 'count', name: 'Events', color: '#D97706' }, { key: 'flags', name: 'Flags', color: '#DC2626' }]} /></div></Card>
            <Card><CardHeader title="Question difficulty analysis" subtitle="Correct-answer rate by difficulty" /><div className="p-4"><BarsChart data={d.charts.difficulty} x="difficulty" bars={[{ key: 'correctPct', name: 'Correct %' }]} unit="%" /></div></Card>
            <Card><CardHeader title="Topic mastery heatmap" subtitle="Lowest first — learning gaps" /><div className="p-4"><Heat items={d.charts.topicMastery.map((t: any) => ({ label: t.topic, value: t.masteryPct }))} /></div></Card>
          </div>
        </>
      )}
    </div>
  );
}
