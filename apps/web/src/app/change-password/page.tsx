'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthLayout } from '@/components/AuthLayout';
import { Button, Field, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { homeFor, useAuth } from '@/lib/auth';

export default function ChangePassword() {
  const { me, refresh } = useAuth();
  const router = useRouter();
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold text-indigo-navy">Change Password</h1>
      <p className="mt-1 text-sm text-ink-muted">{me?.mustChangePassword ? 'You signed in with a temporary password. Please set your own password to continue.' : 'Update your password.'}</p>
      <form className="mt-6 space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setErr('');
        if (pw !== pw2) return setErr('Passwords do not match');
        setBusy(true);
        try { await api.post('/auth/change-password', { currentPassword: cur, newPassword: pw }); await refresh(); router.replace(homeFor(me?.role)); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
      }}>
        <Field label="Current / temporary password" required><Input name="current" type="password" value={cur} onChange={(e) => setCur(e.target.value)} required /></Field>
        <Field label="New password" required hint="8+ characters with letters and numbers"><Input name="new" type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
        <Field label="Confirm new password" required><Input name="confirm" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></Field>
        {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <Button type="submit" className="w-full" loading={busy}>Save password</Button>
      </form>
    </AuthLayout>
  );
}
