'use client';
import { useState } from 'react';
import { AuthLayout } from '@/components/AuthLayout';
import { Button, Field, Input } from '@/components/ui';
import { api } from '@/lib/api';

export default function Forgot() {
  const [id, setId] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold text-indigo-navy">Forgot Password</h1>
      <p className="mt-2 rounded-xl bg-indigo-soft p-3 text-sm text-indigo-navy" data-testid="forgot-admin-note"><b>Students:</b> Forgot your password? Please contact your institution administrator with your enrollment number for password recovery. <a href="/contact-admin" className="font-semibold underline">Contact Admin</a></p>
      <p className="mt-3 text-sm text-ink-muted">Staff with a registered email can also request a reset link below (works only when email is configured).</p>
      <form className="mt-6 space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { setMsg((await api.post('/auth/forgot-password', { identifier: id })).message); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } }}>
        <Field label="Email / Login ID" required><Input value={id} onChange={(e) => setId(e.target.value)} required /></Field>
        <Button type="submit" className="w-full" loading={busy}>Send reset link</Button>
        {msg && <p className="rounded-lg bg-indigo-soft p-3 text-sm text-indigo-navy">{msg}</p>}
      </form>
    </AuthLayout>
  );
}
