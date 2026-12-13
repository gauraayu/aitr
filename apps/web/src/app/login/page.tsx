'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, User, Lock, LogIn } from 'lucide-react';
import { AuthLayout, AuthHeading, IconInput } from '@/components/AuthLayout';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { homeFor, useAuth } from '@/lib/auth';

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh, me } = useAuth();
  const [identifier, setId] = useState('');
  const [password, setPw] = useState('');
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);
  const [demoUser, setDemoUser] = useState('');
  useEffect(() => {
    fetch('/api/config/public').then((r) => r.json()).then((j) => setDemo(!!j?.data?.demoAccounts)).catch(() => null);
  }, []);
  useEffect(() => {
    if (me) router.replace(me.mustChangePassword ? '/change-password' : params.get('next') || homeFor(me.role));
  }, [me, router, params]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await api.post('/auth/login', { identifier, password, remember });
      await refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout fit>
      <AuthHeading title="Welcome Back" subtitle="Sign in to the AITR Smart Assessment & Live Proctoring Portal" icon={<LogIn className="h-7 w-7" />} />
      <form onSubmit={submit} className="space-y-[clamp(12px,2.2vh,20px)]">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">Login ID, Email or Enrollment Number <span className="text-bad">*</span></span>
          <IconInput icon={<User className="h-5 w-5" />} name="identifier" autoComplete="username" placeholder="Login ID, email or enrollment number" value={identifier} onChange={(e) => setId(e.target.value)} required autoFocus />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">Password <span className="text-bad">*</span></span>
          <IconInput icon={<Lock className="h-5 w-5" />} name="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPw(e.target.value)} required
            trailing={<button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="p-1 text-ink-muted hover:text-indigo">{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>} />
        </label>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-ink"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded accent-indigo" /> Remember me</label>
          <Link href="/forgot-password" className="font-medium text-indigo hover:underline">Forgot password?</Link>
        </div>
        {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{err}</p>}
        <Button type="submit" className="h-12 w-full rounded-xl text-base" loading={busy}><LogIn className="h-5 w-5" /> Sign In</Button>
      </form>
      <div className="mt-[clamp(14px,2.6vh,28px)] flex items-center gap-3 text-sm text-ink-muted">
        <span className="h-px flex-1 bg-ink-line" />
        <span>New student? <Link href={`/register${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`} className="font-semibold text-indigo underline-offset-2 hover:underline">Student Registration</Link></span>
        <span className="h-px flex-1 bg-ink-line" />
      </div>
      <p className="mt-3 text-center text-xs text-ink-muted">Teacher and admin accounts are created by authorised administrators. Need help? <Link href="/contact-admin" className="font-semibold text-indigo underline" data-testid="contact-admin">Contact Admin</Link></p>
      {demo && (
        <div className="mt-[clamp(10px,2vh,20px)] rounded-xl border border-amber-200 bg-amber-50 p-3" data-testid="demo-logins">
          <label htmlFor="demo-user" className="text-xs font-semibold text-amber-900">Demo account (development only — switched off in production)</label>
          <div className="mt-2 flex gap-2">
            <select id="demo-user" value={demoUser} onChange={(e) => setDemoUser(e.target.value)} data-testid="demo-select"
              className="h-10 flex-1 rounded-lg border border-amber-300 bg-white px-3 text-sm text-indigo-navy focus:border-indigo focus:outline-none">
              <option value="">Choose a demo user…</option>
              <option value="demo.headadmin">Head Admin — demo.headadmin</option>
              <option value="demo.admin">Admin / HOD — demo.admin</option>
              <option value="demo.teacher">Teacher — demo.teacher</option>
              <option value="demo.student">Student — demo.student</option>
            </select>
            <button type="button" disabled={!demoUser || busy} data-testid="demo-go" onClick={async () => {
              setErr(''); setBusy(true);
              try { await api.post('/auth/login', { identifier: demoUser, password: 'Demo@1234' }); await refresh(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
            }} className="h-10 rounded-lg bg-indigo px-4 text-sm font-semibold text-white hover:bg-indigo-deep disabled:opacity-50">Sign in</button>
          </div>
          <p className="mt-2 text-[10px] text-amber-800">Password for every demo user: <span className="font-mono">Demo@1234</span></p>
        </div>
      )}
    </AuthLayout>
  );
}

export default function Login() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
