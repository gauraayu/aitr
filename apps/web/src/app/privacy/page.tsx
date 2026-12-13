import Link from 'next/link';
import { BrandLogos } from '@/components/Brand';
export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <BrandLogos size="md" />
      <h1 className="mt-8 text-2xl font-semibold text-indigo-navy">Privacy Policy</h1>
      <p className="mt-4 leading-relaxed text-ink-muted">The portal collects only what is needed to run assessments: your account details, answers, marks and examination activity events (such as full-screen exits, tab switches, copy-paste attempts and inactivity). When a teacher enables camera monitoring, face detection runs on your own device and only summarised events are sent to the server; video is not recorded by default. Microphone and screen sharing are used only when enabled for an examination and after your permission. Monitoring stops automatically when the examination ends. Flags are reviewed by teachers and are never treated as automatic proof of misconduct. Data is retained according to institutional policy and is accessible only to authorised staff.</p>
      <Link href="/" className="mt-8 inline-block text-sm text-indigo hover:underline">← Back to home</Link>
    </div>
  );
}
