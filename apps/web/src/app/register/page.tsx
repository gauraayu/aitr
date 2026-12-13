'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { User, Mail, Lock, Eye, EyeOff, UserPlus, IdCard, CheckCircle2, Hash, Phone, Clock } from 'lucide-react';
import { AuthLayout, AuthHeading, IconInput } from '@/components/AuthLayout';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';

const Label = ({ children, req }: { children: React.ReactNode; req?: boolean }) => <span className="mb-1.5 block text-sm font-semibold text-ink">{children} {req && <span className="text-bad">*</span>}</span>;
const sel = 'h-12 w-full rounded-xl border border-ink-line bg-white px-3 text-sm focus:border-indigo focus:outline-none focus:ring-2 focus:ring-indigo/15';

function RegisterInner() {
  const next = useSearchParams().get('next') ?? '';
  const code = (next.match(/code=([A-Za-z0-9]+)/) ?? [])[1];
  const [f, setF] = useState({ name: '', enrollmentNumber: '', rollNumber: '', email: '', mobile: '', course: 'B.Tech', branch: '', academicYear: '', semester: '', section: '', password: '', confirm: '' });
  const [agree, setAgree] = useState(false);
  const [show, setShow] = useState({ p: false, c: false });
  const [err, setErr] = useState('');
  const [done, setDone] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const eye = (k: 'p' | 'c') => <button type="button" aria-label={show[k] ? 'Hide password' : 'Show password'} onClick={() => setShow({ ...show, [k]: !show[k] })} className="p-1 text-ink-muted hover:text-indigo">{show[k] ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (f.password !== f.confirm) return setErr('Passwords do not match');
    if (!agree) return setErr('Please accept the Terms of Use and Privacy Policy');
    setBusy(true);
    try {
      const r = await api.post('/auth/register', { name: f.name, email: f.email, enrollmentNumber: f.enrollmentNumber, rollNumber: f.rollNumber, course: f.course, branch: f.branch, academicYear: f.academicYear, semester: Number(f.semester), section: f.section, password: f.password, confirmPassword: f.confirm });
      setDone(r);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout>
      <AuthHeading title="Create an Account" subtitle="One-time student registration for the AITR Smart Assessment & Live Proctoring Portal" icon={<UserPlus className="h-7 w-7" />} />
      {code && !done && <p className="mb-4 rounded-xl bg-[#E0F7FB] px-4 py-2.5 text-sm text-[#0E7490]" data-testid="code-kept">Examination code <b className="font-mono">{code}</b> is kept — after registering and signing in you go straight to its waiting room.</p>}
      {done ? (
        done.approved ? (
          <div className="rounded-2xl bg-gog-soft p-5 text-sm text-green-900" data-testid="register-done">
            <CheckCircle2 className="mb-2 h-6 w-6 text-gog" />
            Account created and verified against the institution records. {done.groups ? `You were added to ${done.groups} class${done.groups > 1 ? 'es' : ''} automatically.` : ''} Sign in with your enrollment number, email or login ID <b>{done.loginId}</b>.
            <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="mt-4 block font-semibold text-indigo hover:underline">{code ? 'Sign in and continue to the examination →' : 'Continue to sign in →'}</Link>
          </div>
        ) : (
          <div className="rounded-2xl bg-amber-50 p-5 text-sm text-amber-900" data-testid="register-pending">
            <Clock className="mb-2 h-6 w-6 text-amber-600" />
            Account created. <b>{done.status}.</b> You can sign in as soon as your teacher or the institution administrator approves it — usually before your next class.
          </div>
        )
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          <label className="block"><Label req>Full Name</Label><IconInput icon={<User className="h-5 w-5" />} placeholder="Enter your full name" value={f.name} onChange={set('name')} required /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><Label req>Enrollment Number</Label><IconInput icon={<Hash className="h-5 w-5" />} placeholder="e.g. 0827CS231039" value={f.enrollmentNumber} onChange={set('enrollmentNumber')} required data-testid="reg-enrollment" /></label>
            <label className="block"><Label req>Roll Number</Label><IconInput icon={<IdCard className="h-5 w-5" />} placeholder="e.g. 0827CS231001" value={f.rollNumber} onChange={set('rollNumber')} required /></label>
          </div>
          <label className="block"><Label req>Institutional Email</Label><IconInput icon={<Mail className="h-5 w-5" />} type="email" placeholder="name@acropolis.in" value={f.email} onChange={set('email')} required /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><Label>Mobile Number</Label><IconInput icon={<Phone className="h-5 w-5" />} placeholder="Optional" value={f.mobile} onChange={set('mobile')} inputMode="tel" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="block"><Label req>Course</Label><select className={sel} value={f.course} onChange={set('course')} required>{['B.Tech', 'M.Tech', 'MCA', 'BCA', 'MBA', 'B.Sc', 'Diploma'].map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="block"><Label req>Branch</Label><input className={sel} placeholder="CSE" value={f.branch} onChange={set('branch')} required /></label>
            <label className="block"><Label req>Academic Year</Label><select className={sel} value={f.academicYear} onChange={set('academicYear')} required><option value="">Select</option>{['First Year', 'Second Year', 'Third Year', 'Fourth Year'].map((y) => <option key={y}>{y}</option>)}</select></label>
            <label className="block"><Label req>Semester</Label><select className={sel} value={f.semester} onChange={set('semester')} required><option value="">Select</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="block"><Label req>Section</Label><input className={sel} placeholder="A" value={f.section} onChange={set('section')} required /></label>
          </div>
          <label className="block"><Label req>Password</Label><IconInput icon={<Lock className="h-5 w-5" />} type={show.p ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a strong password" title="At least 8 characters with letters and numbers" value={f.password} onChange={set('password')} required trailing={eye('p')} /></label>
          <label className="block"><Label req>Confirm Password</Label><IconInput icon={<Lock className="h-5 w-5" />} type={show.c ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter your password" value={f.confirm} onChange={set('confirm')} required trailing={eye('c')} /></label>
          <label className="flex items-center gap-3 text-sm text-ink">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="h-5 w-5 rounded accent-indigo" />
            <span>I agree to the <Link href="/terms" className="font-semibold text-indigo underline">Terms of Use</Link> and <Link href="/privacy" className="font-semibold text-indigo underline">Privacy Policy</Link>.</span>
          </label>
          {err && (
            <div role="alert" data-testid="register-error" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {err}
              {/already registered/i.test(err) && <Link href="/contact-admin" className="mt-1 block font-semibold underline">Contact Admin</Link>}
            </div>
          )}
          <Button type="submit" className="h-12 w-full rounded-xl text-base" loading={busy}><UserPlus className="h-5 w-5" /> Create Account</Button>
          <div className="flex items-center gap-3 pt-1 text-sm text-ink-muted">
            <span className="h-px flex-1 bg-ink-line" />
            <span>Already have an account? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-indigo underline">Sign In</Link></span>
            <span className="h-px flex-1 bg-ink-line" />
          </div>
          <p className="text-center text-[11px] text-ink-muted">Register only once with your own enrollment number — the same account works for every teacher, subject and semester.</p>
        </form>
      )}
    </AuthLayout>
  );
}
export default function Register() { return <Suspense><RegisterInner /></Suspense>; }