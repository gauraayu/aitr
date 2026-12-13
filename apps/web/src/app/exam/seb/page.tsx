'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { BrandLogos } from '@/components/Brand';
import { JoinBox } from '@/components/JoinBox';
import { useAuth } from '@/lib/auth';
import Link from 'next/link';
function Inner() {
  const code = useSearchParams().get('code') ?? '';
  const { me } = useAuth();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ink-bg p-6">
      <BrandLogos size="md" />
      <div className="w-full max-w-sm rounded-xl border border-ink-line bg-white p-6">
        <h1 className="mb-1 text-lg font-semibold text-indigo-navy">Safe Exam Browser</h1>
        <p className="mb-4 text-xs text-ink-muted">You are inside SEB. {me ? 'Confirm the code to join.' : 'Sign in first.'}</p>
        {me ? <JoinBox initial={code} /> : <Link className="text-indigo underline" href={`/login?next=${encodeURIComponent(`/exam/seb?code=${code}`)}`}>Sign in</Link>}
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
