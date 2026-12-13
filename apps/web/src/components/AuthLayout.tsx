/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { ThemeToggle } from './ThemeToggle';
import { Logo, PartnerMark } from './Brand';
import type { ReactNode } from 'react';
import { ShieldCheck, Code2, Video, BarChart3, GraduationCap } from 'lucide-react';

const FEATURES = [
  { icon: ShieldCheck, label: ['Secure', 'Examinations'], tint: 'bg-indigo-soft text-indigo' },
  { icon: Code2, label: ['Inbuilt', 'Compiler'], tint: 'bg-gog-soft text-gog' },
  { icon: Video, label: ['Live', 'Proctoring'], tint: 'bg-sky-100 text-sky-500' },
  { icon: BarChart3, label: ['Academic', 'Analytics'], tint: 'bg-gog-soft text-gog' },
];

/** Split-screen auth layout matching the AITR design: brand story + campus on the left, form card on the right. */
/** `fit`: the whole page fits one laptop screen with no vertical scrolling (login). Long forms (registration) leave it off. */
export function AuthLayout({ children, fit }: { children: ReactNode; fit?: boolean }) {
  return (
    <div className={`relative min-h-screen overflow-hidden ${fit ? 'lg:h-screen' : ''}`} data-fit={fit ? '1' : undefined}>
    <div className="absolute inset-0 bg-gradient-to-br from-white via-[#F8F9FD] to-[#EEF0FA] dark:from-[#121212] dark:via-[#1A1A1D] dark:to-[#1C1C1F]" aria-hidden />
      {/* campus photo, bleeding off the bottom-left edge */}
      <img
        src="/brand/campus-wide.jpg"
        alt="Acropolis Institute campus entrance"
        className={`pointer-events-none absolute bottom-0 left-0 hidden object-cover lg:block ${fit ? 'h-[37vh] w-[57vw] object-[center_4%]' : 'aspect-[1254/795] w-[46vw] max-w-[700px] object-bottom'} [mask-image:linear-gradient(to_bottom,transparent_0%,black_5%),linear-gradient(to_right,black_72%,transparent_100%)] [mask-composite:intersect] [-webkit-mask-composite:source-in]`}
      />
      {/* decorative swooshes drawn over the photo (AITR red/indigo, sky, GoG green) */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden>
        <path d="M700 -20 C 900 60, 930 220, 840 330" fill="none" stroke="#E53935" strokeOpacity="0.6" strokeWidth="7" />
        <path d="M760 250 C 830 190, 900 160, 980 140" fill="none" stroke="#38BDF8" strokeOpacity="0.35" strokeWidth="12" />
        <path d="M-20 420 C 80 470, 120 540, 140 620" fill="none" stroke="#38BDF8" strokeOpacity="0.3" strokeWidth="6" />
        <path d="M-40 830 C 300 880, 650 905, 980 855" fill="none" stroke="#E53935" strokeWidth="9" />
        <path d="M-40 875 C 320 920, 700 930, 1040 860" fill="none" stroke="#373486" strokeWidth="34" />
        <path d="M600 905 C 760 880, 880 850, 1000 800" fill="none" stroke="#38BDF8" strokeOpacity="0.8" strokeWidth="10" />
        <path d="M700 910 C 830 890, 920 860, 1010 820" fill="none" stroke="#2DD4BF" strokeOpacity="0.7" strokeWidth="8" />
        <path d="M1380 930 C 1460 870, 1540 840, 1640 820" fill="none" stroke="#479C55" strokeOpacity="0.2" strokeWidth="50" />
      </svg>

      <div className={`relative mx-auto grid max-w-[1500px] items-center gap-10 px-6 lg:grid-cols-[1.2fr_1fr] lg:px-14 ${fit ? 'min-h-screen py-6 lg:h-screen lg:py-[3vh]' : 'min-h-screen py-10'}`}>
        {/* Left: brand story */}
        <div className={`relative hidden self-start lg:block ${fit ? 'pt-[1vh]' : 'pt-4 lg:pb-[min(29vw,445px)]'}`}>
          <div className="flex items-center gap-5">
            <Logo which="aitr" height={52} />
            <PartnerMark size={22} />
            <Logo which="gog" height={54} />
          </div>
          <span className={`${fit ? 'mt-[2.5vh] text-[clamp(13px,1.9vh,16px)]' : 'mt-7 text-base'} inline-flex w-fit items-center gap-2.5 rounded-xl bg-indigo-soft px-4 py-2 font-medium text-indigo`}>
            <GraduationCap className="h-5 w-5" /> AITR Academic Assessment Platform
          </span>
          <h1 className={`font-extrabold leading-[1.08] tracking-tight ${fit ? 'mt-[2vh] text-[clamp(2rem,6.2vh,3.6rem)]' : 'mt-5 text-[3.4rem] xl:text-6xl'}`}>
            <span className="text-indigo">Smart Assessment &amp;</span>
            <br />
            <span className="text-gog">Live Proctoring</span> <span className="text-indigo">Portal</span>
          </h1>
          <span className={`${fit ? 'mt-[1.6vh]' : 'mt-4'} block h-1.5 w-28 rounded-full bg-[#E53935]`} aria-hidden />
          <p className={`max-w-2xl leading-relaxed text-indigo-navy ${fit ? 'mt-[2vh] text-[clamp(14px,2.2vh,18px)]' : 'mt-5 text-lg'}`}>
            Conduct secure examinations, coding assessments, and classroom tests with intelligent live monitoring and comprehensive academic insights.
          </p>
          <ul className={`flex max-w-xl items-start divide-x divide-ink-line ${fit ? 'mt-[2.4vh]' : 'mt-6'}`}>
            {FEATURES.map((f) => (
              <li key={f.label[0]} className="flex flex-1 flex-col items-center px-3 text-center">
                <span className={`rounded-xl ${fit ? 'p-[clamp(6px,1.3vh,12px)]' : 'p-3'} ${f.tint}`}><f.icon className="h-6 w-6" /></span>
                <span className="mt-2 text-sm font-semibold leading-tight text-indigo-navy">{f.label[0]}<br />{f.label[1]}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right: form card */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="mb-6 flex items-center gap-4 lg:hidden">
            <Logo which="aitr" height={36} />
            <PartnerMark size={16} />
            <Logo which="gog" height={38} />
          </div>
          <div className={`relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-white bg-white/95 shadow-[0_24px_70px_rgba(25,29,64,0.13)] backdrop-blur ${fit ? 'auth-fit p-7 sm:px-10 sm:py-[clamp(20px,4vh,40px)]' : 'p-8 sm:p-11'}`}>
            <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border-[14px] border-sky-200/40" aria-hidden />
            <div className="relative">{children}</div>
          </div>
          <p className={`${fit ? 'mt-[1.5vh]' : 'mt-5'} flex items-center gap-3 text-xs text-ink-muted`}><Link href="/" className="hover:text-indigo">← Back to home</Link><ThemeToggle /></p>
        </div>
      </div>
    </div>
  );
}

/** Card heading with the red accent bar and an icon badge, as in the AITR design. */
export function AuthHeading({ title, subtitle, icon }: { title: string; subtitle?: string; icon?: ReactNode }) {
  return (
    <div className="mb-[clamp(16px,3vh,28px)] flex items-start justify-between gap-4">
      <div>
        <h1 className="text-[clamp(1.6rem,4.2vh,2.1rem)] font-extrabold tracking-tight text-indigo">{title}</h1>
        <span className="mt-2 block h-1.5 w-20 rounded-full bg-[#E53935]" aria-hidden />
        {subtitle && <p className="mt-3 text-[15px] text-indigo-navy">{subtitle}</p>}
      </div>
      {icon && <span className="rounded-2xl bg-indigo-soft p-3.5 text-indigo">{icon}</span>}
    </div>
  );
}

/** Text input with a leading icon (and optional trailing control), styled for the auth card. */
export function IconInput({ icon, trailing, className, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { icon: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted">{icon}</span>
      <input {...p} className={`h-[clamp(42px,6vh,48px)] w-full rounded-xl border border-ink-line bg-white pl-11 ${trailing ? 'pr-11' : 'pr-4'} text-sm text-ink placeholder:text-ink-muted/80 focus:border-indigo focus:outline-none focus:ring-2 focus:ring-indigo/15 ${className ?? ''}`} />
      {trailing && <span className="absolute right-3 top-1/2 -translate-y-1/2">{trailing}</span>}
    </div>
  );
}