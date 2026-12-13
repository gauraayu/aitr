'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AuthLayout } from '@/components/AuthLayout';
import { Button, Field, Input } from '@/components/ui';
import { api } from '@/lib/api';

function Inner() {
  const token = useSearchParams().get('token') ?? '';
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold text-indigo-navy">Set a new password</h1>
      <form className="mt-6 space-y-4" onSubmit={async (e) => { e.preventDefault(); try { await api.post('/auth/reset-password', { token, newPassword: pw }); setMsg({ ok: true, t: 'Password updated.' }); } catch (e: any) { setMsg({ ok: false, t: e.message }); } }}>
        <Field label="New password" hint="8+ characters with letters and numbers"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
        <Button type="submit" className="w-full">Update password</Button>
        {msg && <p className={`rounded-lg p-3 text-sm ${msg.ok ? 'bg-gog-soft text-green-900' : 'bg-red-50 text-red-700'}`}>{msg.t} {msg.ok && <Link href="/login" className="underline">Sign in</Link>}</p>}
      </form>
    </AuthLayout>
  );
}
export default function Reset() { return <Suspense><Inner /></Suspense>; }
