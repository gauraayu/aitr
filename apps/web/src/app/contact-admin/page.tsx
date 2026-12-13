import Link from 'next/link';
import { LifeBuoy, KeyRound, ShieldAlert, Mail } from 'lucide-react';
import { AuthLayout, AuthHeading } from '@/components/AuthLayout';

export const metadata = { title: 'Contact Admin — AITR Smart Assessment Portal' };

export default function ContactAdmin() {
  return (
    <AuthLayout>
      <AuthHeading title="Contact Admin" subtitle="Account help from your institution administrator" icon={<LifeBuoy className="h-7 w-7" />} />
      <div className="space-y-3 text-sm text-ink">
        <div className="rounded-xl border border-ink-line p-4"><p className="flex items-center gap-2 font-semibold text-indigo-navy"><KeyRound className="h-4 w-4" /> Forgot your password?</p><p className="mt-1 text-ink-muted">Contact your institution administrator with your <b>enrollment number</b> and college ID card. After verifying you, the administrator gives you a temporary password; you set a new permanent password when you sign in.</p></div>
        <div className="rounded-xl border border-ink-line p-4"><p className="flex items-center gap-2 font-semibold text-indigo-navy"><ShieldAlert className="h-4 w-4" /> Enrollment number already registered?</p><p className="mt-1 text-ink-muted">If you did not create that account, tell the administrator. They verify your identity, deactivate the disputed account, and release your enrollment number so you can register yourself. The other account&apos;s records are kept separately and never given to you.</p></div>
        <div className="rounded-xl border border-ink-line p-4"><p className="flex items-center gap-2 font-semibold text-indigo-navy"><Mail className="h-4 w-4" /> Where to go</p><p className="mt-1 text-ink-muted">Visit the department office or your HOD during working hours. Administrators can never see your password.</p></div>
        <p className="pt-2 text-center"><Link href="/login" className="font-semibold text-indigo underline">Back to Sign In</Link></p>
      </div>
    </AuthLayout>
  );
}
