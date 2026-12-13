'use client';
import { PageHeader } from '@/components/ui';
import { AnalyticsView } from '@/components/AnalyticsView';
export default function Page() { return <><PageHeader title="Global Analytics" subtitle="Filter by department, teacher, classroom, branch, semester, section, subject and date." /><AnalyticsView admin /></>; }
