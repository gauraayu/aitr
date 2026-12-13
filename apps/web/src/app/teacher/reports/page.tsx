'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { ReportsCenter } from '@/components/ReportsCenter';
function Inner() { const c = useSearchParams().get('classroomId') ?? undefined; return <><PageHeader title="Reports Centre" subtitle="Daily, weekly, monthly, semester, student, assessment and proctoring reports — PDF, Excel and CSV." /><ReportsCenter initialClassroom={c} /></>; }
export default function Page() { return <Suspense><Inner /></Suspense>; }
