'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card, PageHeader } from '@/components/ui';
import { JoinBox } from '@/components/JoinBox';
function Inner() {
  const code = useSearchParams().get('code') ?? '';
  return <><PageHeader title="Join Assessment" subtitle="Enter the examination code (or scan the QR code shown by your teacher)." /><Card className="max-w-md p-6"><JoinBox initial={code} auto={!!code} /></Card></>;
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
