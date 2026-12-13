import Link from 'next/link';
import { BrandLogos } from '@/components/Brand';
export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <BrandLogos size="md" />
      <h1 className="mt-8 text-2xl font-semibold text-indigo-navy">Terms of Use</h1>
      <p className="mt-4 leading-relaxed text-ink-muted">Use your own account and keep your password private. Follow the instructions of each examination, including full-screen and camera requirements when enabled. Attempts to bypass security controls, share questions, or access other students' data are prohibited and may be reviewed under institutional academic integrity policies. The institution may update these terms; continued use means acceptance.</p>
      <Link href="/" className="mt-8 inline-block text-sm text-indigo hover:underline">← Back to home</Link>
    </div>
  );
}
