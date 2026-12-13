/* eslint-disable @next/next/no-img-element */
import clsx from 'clsx';
import { Handshake } from 'lucide-react';

/**
 * Original AITR (primary) and Geeks of Gurukul (secondary) logos — used unchanged, aspect ratio preserved.
 * AITR is always rendered larger than GoG.
 */
/** The original logo files have wide white margins. Each logo is shown in a box with the logo's own
 *  proportions and the margin cropped away (object-fit: cover), so the files stay untouched. */
const LOGO = {
  aitr: { src: '/brand/aitr-logo-trim.png', alt: 'Acropolis Institute of Technology and Research (AITR)', ratio: 4.51 },
  gog: { src: '/brand/gog-logo-trim.png', alt: 'Geeks of Gurukul', ratio: 3.15 },
} as const;

/** Clear, margin-free logo files (public/brand/*-trim.png, cut from the originals without changing design or colours). */
export function Logo({ which, height, className }: { which: keyof typeof LOGO; height: number; className?: string }) {
  if (which === 'aitr') {
    // AITR: cut exactly from the original 400×181 file (logo area x 20–366, y 61–133), so no extra file is needed
    const k = height / 72;
    return (
      <span className={clsx('relative inline-block shrink-0 overflow-hidden', className)} style={{ height, width: Math.round(346 * k) }}>
        <img src="/brand/aitr-logo.png" alt={LOGO.aitr.alt} className="absolute max-w-none mix-blend-multiply dark:mix-blend-normal" style={{ width: Math.round(400 * k), height: Math.round(181 * k), left: -Math.round(20 * k), top: -Math.round(61 * k) }} />
      </span>
    );
  }
  const l = LOGO[which];
  return <img src={l.src} alt={l.alt} className={clsx('shrink-0 object-contain mix-blend-multiply dark:mix-blend-normal', className)} style={{ height, width: Math.round(height * l.ratio) }} />;
}

/** Partnership mark between the AITR and GoG logos. */
export function PartnerMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <span className={clsx('flex shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-indigo shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/5 dark:text-[#C4C2FF]', className)} style={{ width: size + 14, height: size + 14 }} title="AITR × Geeks of Gurukul partnership" aria-label="in partnership with">
      <Handshake style={{ width: size, height: size }} strokeWidth={1.75} />
    </span>
  );
}

export function BrandLogos({ size = 'md', className, divider = true }: { size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string; divider?: boolean }) {
  const h = { xs: [30, 32], sm: [40, 42], md: [50, 52], lg: [64, 66] }[size];
  return (
    <div className={clsx('flex items-center gap-3', className)}>
      <Logo which="aitr" height={h[0]} />
      {divider && <PartnerMark size={Math.round(h[1] * 0.62)} />}
      <Logo which="gog" height={h[1]} />
    </div>
  );
}

export const PLATFORM = 'Smart Assessment & Live Proctoring Portal';
export const TAGLINE = 'Smart Assessments. Secure Examinations. Better Academic Insights.';