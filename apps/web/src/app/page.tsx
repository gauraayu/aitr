'use client';
import Link from 'next/link';
import { motion, AnimatePresence, useScroll, useSpring, useReducedMotion } from 'framer-motion';
import {
  ShieldCheck, Zap, Library, Code2, Radar, ScanFace, Lock, BarChart3, FileDown, ArrowRight, Maximize, ClipboardX, MonitorX, Timer, Eye, Video, KeyRound,
  UserCheck, PlayCircle, Cpu, MonitorPlay, UserCircle2, Layers, ChevronRight, Link2, Laptop2, FileCheck2, GraduationCap, Users, Building2, CheckCircle2, AlertTriangle, Activity,
} from 'lucide-react';
import { BrandLogos, Logo, PLATFORM, TAGLINE } from '@/components/Brand';
import { Badge } from '@/components/ui';
import { useEffect, useRef, useState } from 'react';
import { VirtualClassroom } from '@/components/live/VirtualClassroom';
import { ThemeToggle } from '@/components/ThemeToggle';

const FEATURES = [
  { icon: Zap, t: 'Instant Assessment Creation', d: 'Create a test in minutes — type questions on the spot during a lecture or pick from your bank.' },
  { icon: Library, t: 'Smart Question Bank', d: 'Reusable, versioned questions with answers, images, Excel import and sharing between faculty.' },
  { icon: Lock, t: 'Secure Examination Environment', d: 'Full-screen enforcement, copy-paste blocking and tab-switch detection, configurable per test.' },
  { icon: Code2, t: 'Inbuilt Coding Compiler', d: 'Python, C, C++, Java, JavaScript and SQL run in an isolated sandbox with hidden test cases.' },
  { icon: Radar, t: 'Live Classroom Monitoring', d: 'A real-time command centre: progress, inactivity, alerts and controls for every student.' },
  { icon: ScanFace, t: 'AI-Assisted Camera Proctoring', d: 'On-device face, head-movement and gaze estimation that raises review flags — never verdicts.' },
  { icon: ShieldCheck, t: 'Optional Safe Exam Browser', d: 'Require SEB for high-stakes exams only — verified with official Config Key / Browser Exam Key.' },
  { icon: BarChart3, t: 'Academic Analytics', d: 'Topic mastery, question difficulty, participation and performance trends from real records.' },
  { icon: FileDown, t: 'Downloadable Reports', d: 'Daily, weekly, monthly and semester reports in PDF, Excel and CSV with institutional branding.' },
];
const FLOW = [
  { icon: ClipboardList2, t: 'Teacher Creates Assessment' },
  { icon: KeyRound, t: 'Unique Exam Code Generated' },
  { icon: UserCheck, t: 'Student Joins Assessment' },
  { icon: Cpu, t: 'System Verification' },
  { icon: Lock, t: 'Secure Examination' },
  { icon: Radar, t: 'Live Proctoring' },
  { icon: FileCheck2, t: 'Automatic Evaluation' },
  { icon: BarChart3, t: 'Reports and Analytics' },
];
function ClipboardList2(p: any) {
  return <Library {...p} />;
}
const SECURITY = [
  { icon: Maximize, t: 'Mandatory full-screen mode', d: 'Strict assessments start only in full screen.' },
  { icon: Timer, t: '10-second return rule', d: 'Leaving full screen locks the paper and auto-submits if the student does not return in time — enforced on the server.' },
  { icon: ClipboardX, t: 'Copy-paste restrictions', d: 'Blocked in every answer box and the code editor; each attempt is logged.' },
  { icon: MonitorX, t: 'Tab-switch detection', d: 'Leaving the exam page is detected, timed and reported live.' },
  { icon: Eye, t: 'Head movement detection', d: 'Approximate head direction and gaze, processed on the student’s device.' },
  { icon: Video, t: 'Webcam monitoring', d: 'Optional live view — or only for students who get flagged, to save bandwidth.' },
  { icon: ShieldCheck, t: 'Optional Safe Exam Browser', d: 'Device-level lockdown when an exam needs it.' },
];

const HIGHLIGHTS = [
  { icon: ShieldCheck, t: 'Secure Exams', d: 'Full-screen, copy-paste and tab-switch protection' },
  { icon: MonitorPlay, t: 'Live Proctoring', d: 'Real-time classroom view with instant alerts' },
  { icon: Code2, t: 'Coding Assessments', d: 'Built-in compiler with hidden test cases' },
  { icon: BarChart3, t: 'Academic Insights', d: 'Detailed performance and analytical reports' },
];
/** Facts about the platform itself — not usage numbers. */
const FACTS = [
  { icon: Library, v: '12', l: 'Question types' },
  { icon: Code2, v: '6', l: 'Languages in the compiler' },
  { icon: FileDown, v: 'PDF · Excel · CSV', l: 'Downloadable reports' },
  { icon: ShieldCheck, v: 'Self-hosted', l: 'Runs on AITR’s own servers' },
];
const NAV = [['#home', 'Home'], ['#about', 'About'], ['#features', 'Features'], ['#how', 'How It Works']];

export default function Landing() {
  const [active, setActive] = useState('#home');
  return (
    <div className="bg-white text-ink">
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/90 backdrop-blur dark:border-[#28282C] dark:bg-[#18181B]/90">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-3 px-3 sm:px-4 lg:px-8">
          <BrandLogos size="xs" className="hidden min-w-0 sm:flex" />
          <span className="flex min-w-0 items-center gap-1.5 sm:hidden"><Logo which="aitr" height={20} /><Logo which="gog" height={22} /></span>
          <nav className="hidden items-center gap-1 rounded-full border border-[#E2E8F0] bg-white/70 p-1 text-[13.5px] font-medium text-[#475569] lg:flex dark:border-[#2F2F34] dark:bg-white/5 dark:text-[#B4B4BB]" aria-label="Primary">
            {NAV.map(([h, l]) => (
              <a key={h} href={h} onClick={() => setActive(h)} className={`rounded-full px-3.5 py-1.5 transition ${active === h ? 'bg-[#E3F4EE] font-semibold text-[#064E45] dark:bg-[#11694F]/30 dark:text-[#8FE3C4]' : 'hover:text-[#064E45]'}`}>{l}</a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2"><ThemeToggle /><Link href="/login" className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E45] px-3 py-2 sm:px-4 text-[13.5px] font-semibold text-white shadow-sm hover:bg-[#053D36]"><UserCircle2 className="h-4 w-4" /> Sign In</Link></div>
        </div>
      </header>

      {/* Hero */}
      <section id="home" className="relative overflow-hidden bg-gradient-to-br from-white via-[#F4FAF8] to-[#E8F5F1] dark:from-[#121212] dark:via-[#151817] dark:to-[#132320]">
        {/* AITR campus + teal waves behind the laptop */}
        <div className="pointer-events-none absolute right-0 top-0 hidden h-[78%] w-[54%] lg:block" aria-hidden>
          <img src="/brand/campus-wide.jpg" alt="" className="h-full w-full object-cover object-[center_6%] opacity-90 dark:opacity-30" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 40%), linear-gradient(to bottom, #000 55%, transparent 100%)', maskImage: 'linear-gradient(to right, transparent 0%, #000 40%), linear-gradient(to bottom, #000 55%, transparent 100%)', WebkitMaskComposite: 'source-in', maskComposite: 'intersect' }} />
        </div>
        <svg className="pointer-events-none absolute -bottom-10 right-0 hidden h-[70%] w-[62%] lg:block" viewBox="0 0 800 400" preserveAspectRatio="none" aria-hidden>
          <path d="M0,400 C180,330 300,250 470,250 C620,250 700,170 800,90 L800,400 Z" fill="#0F8A6B" opacity=".22" />
          <path d="M60,400 C250,350 380,300 520,300 C650,300 730,240 800,190 L800,400 Z" fill="#06B6D4" opacity=".16" />
          <path d="M0,330 C210,300 360,210 520,200 C660,190 740,120 800,60" fill="none" stroke="#11B489" strokeWidth="6" opacity=".55" />
        </svg>
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-8 pt-12 lg:grid-cols-[0.92fr_1.08fr] lg:px-8 lg:pt-16">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="min-w-0">
            <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#D5ECE4] bg-white/80 px-3 py-1 text-[12px] font-medium text-[#334155] dark:border-[#2F2F34] dark:bg-white/5 dark:text-[#D4D4D8]"><GraduationCap className="h-3.5 w-3.5 text-[#064E45] dark:text-[#8FE3C4]" /> Acropolis Institute of Technology and Research <span className="h-1 w-1 rounded-full bg-[#11B489]" /> Geeks of Gurukul</span>
            <h1 className="mt-5 text-[40px] font-extrabold leading-[1.1] tracking-tight text-[#101C3D] lg:text-[50px] dark:text-white">Smart Assessment &amp;{' '}<br /><span className="text-[#087F5B] dark:text-[#4ADE9F]">Live Proctoring Portal</span></h1>
            <p className="mt-5 text-[19px] font-semibold leading-snug text-[#101C3D] dark:text-[#E4E4E7]">A Smarter Way to Conduct, Monitor and Evaluate Academic Assessments.</p>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#475569] dark:text-[#A1A1AA]">A centralized academic assessment platform that combines secure examinations, real-time student monitoring, coding assessments, intelligent proctoring, and comprehensive academic analytics.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-[#064E45] px-5 py-3 text-[14px] font-semibold text-white shadow-[0_8px_20px_rgba(15,92,75,0.25)] hover:bg-[#053D36]"><ArrowRight className="h-4 w-4" /> Sign In to Portal</Link>
              <a href="#features" className="inline-flex items-center gap-2 rounded-lg border border-[#B9DED2] bg-white px-5 py-3 text-[14px] font-semibold text-[#064E45] hover:bg-[#F0FAF6] dark:border-[#2F2F34] dark:bg-white/5 dark:text-[#8FE3C4]"><PlayCircle className="h-4 w-4" /> Explore Platform</a>
            </div>
          </motion.div>
          <motion.div className="min-w-0 lg:pt-24" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }}>
            <Laptop><HeroPreview /></Laptop>
          </motion.div>
        </div>

        {/* four highlights */}
        <div className="relative mx-auto max-w-7xl px-4 lg:px-8">
          <div className="my-6 grid gap-4 rounded-2xl border border-[#E2E8F0] bg-white/95 px-5 py-5 shadow-[0_6px_20px_rgba(15,23,42,0.06)] backdrop-blur sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-[#E2E8F0] dark:border-[#2F2F34] dark:bg-[#1C1C1F]/95 dark:lg:divide-[#2F2F34]">
            {HIGHLIGHTS.map((h) => (
              <div key={h.t} className="flex items-start gap-3 lg:px-4 lg:first:pl-0">
                <h.icon className="mt-0.5 h-8 w-8 shrink-0 text-[#087F5B] dark:text-[#4ADE9F]" strokeWidth={1.6} />
                <div className="min-w-0"><p className="text-[14.5px] font-bold text-[#101C3D] dark:text-white">{h.t}</p><p className="text-[12.5px] leading-snug text-[#64748B] dark:text-[#A1A1AA]">{h.d}</p></div>
              </div>
            ))}
          </div>
          {/* platform facts band */}
          <div className="mb-12 grid grid-cols-2 gap-y-4 rounded-2xl bg-gradient-to-r from-[#04332E] via-[#064E45] to-[#04332E] px-4 py-5 text-white shadow-[0_14px_34px_rgba(11,59,54,0.25)] lg:grid-cols-4 lg:divide-x lg:divide-white/15">
            {FACTS.map((f) => (
              <div key={f.l} className="flex items-center justify-center gap-3 px-3">
                <f.icon className="h-7 w-7 shrink-0 text-[#6EE7B7]" strokeWidth={1.6} />
                <div className="min-w-0"><p className="truncate text-[20px] font-extrabold leading-6">{f.v}</p><p className="text-[12px] text-white/75">{f.l}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-16 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold text-indigo-navy">Built for everyday classroom assessment at AITR</h2>
            <p className="mt-3 text-ink-muted">From a five-minute concept check after a lecture to a proctored internal examination, faculty use one portal to create questions with answers, run the test, watch the class live and get reports — while students get a clean, fair examination experience.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {['Integer, numerical, fill-in, coding, SQL and more — no MCQs', 'Different numbers for every student with formula answers', 'Flags are for teacher review only — no automatic mark cuts', 'Open-source, self-hosted, no paid API required'].map((t) => (
              <li key={t} className="flex gap-2 rounded-lg border border-ink-line p-3 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gog" />{t}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Features */}
      <FeatureShowcase />

      <HowItWorks />


      {/* Benefits */}
      <section className="bg-ink-bg py-16">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <h2 className="text-2xl font-semibold text-indigo-navy">Who benefits</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: GraduationCap, t: 'Teachers', d: 'Create tests in minutes, auto-evaluate, monitor live and download ready reports.' },
              { icon: Users, t: 'Students', d: 'A clear, fair exam screen with autosave, recovery after network issues and published feedback.' },
              { icon: Activity, t: 'Academic Heads', d: 'Teacher-wise classes, assessments, participation and incident summaries.' },
              { icon: Building2, t: 'Built for AITR', d: 'One self-hosted platform for Acropolis, with consistent records and AITR-branded reporting.' },
            ].map((b) => (
              <div key={b.t} className="rounded-xl border border-ink-line bg-white p-5">
                <b.icon className="h-5 w-5 text-gog" />
                <p className="mt-3 font-semibold">{b.t}</p>
                <p className="mt-1 text-sm text-ink-muted">{b.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-ink-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <BrandLogos size="md" className="hidden sm:flex" /><BrandLogos size="xs" className="sm:hidden" />
            <p className="mt-3 text-sm font-medium text-indigo-navy">{PLATFORM}</p>
            <p className="text-xs text-ink-muted">{TAGLINE}</p>
          </div>
          <div className="flex flex-wrap gap-6 text-sm text-ink-muted">
            <a href="#features" className="hover:text-indigo">Features</a>
            <Link href="/privacy" className="hover:text-indigo">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-indigo">Terms of Use</Link>
            <Link href="/login" className="hover:text-indigo">Sign In</Link>
          </div>
        </div>
        <p className="border-t border-ink-line py-4 text-center text-[11px] text-ink-muted">© {new Date().getFullYear()} Acropolis Institute of Technology and Research × Geeks of Gurukul</p>
      </footer>
    </div>
  );
}

function PreviewCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-line bg-white p-4 shadow-card">
      <p className="mb-3 text-sm font-semibold text-ink">{title}</p>
      {children}
    </div>
  );
}

/* ================= Platform features: tabs + featured card + feature cards ================= */
const TABS = [
  { k: 'Assessment', icon: Layers, t: 'Instant Assessment Creation', d: 'Create a test in minutes — type questions on the spot, import from Excel or pick from your question bank.', points: ['Quick test setup with a join code', '12 question types, including coding and SQL', 'Import questions from Excel'], cta: 'Create Test Now' },
  { k: 'Proctoring', icon: Video, t: 'Live Classroom Monitoring', d: 'An animated examination hall shows every student at their desk, with live status, alerts and teacher controls.', points: ['Students appear as they join', 'Tab-switch, full-screen and inactivity alerts', 'Warn, pause or extend time instantly'], cta: 'Open Live Room' },
  { k: 'Coding', icon: Code2, t: 'Inbuilt Coding Compiler', d: 'Students write and run code inside the exam; answers are checked against public and hidden test cases.', points: ['Python, C, C++, Java, JavaScript and SQL', 'Hidden test cases for fair marking', 'Model answers verified before the test'], cta: 'Try a Coding Test' },
  { k: 'Security', icon: ShieldCheck, t: 'Secure Examination Environment', d: 'Protection configured per test, from a quick class quiz to a high-stakes end-semester exam.', points: ['Full-screen and copy-paste protection', 'Personal watermark on every screen', 'Optional Safe Exam Browser'], cta: 'See Security Options' },
  { k: 'Analytics', icon: BarChart3, t: 'Academic Analytics', d: 'Understand how each class and student is doing, from real examination records.', points: ['Topic-wise and question-wise analysis', 'Leaderboards with a top-three podium', 'Grade trends for every student'], cta: 'View Analytics' },
  { k: 'Reports', icon: FileDown, t: 'Downloadable Reports', d: 'Daily, weekly, monthly and semester reports with AITR branding, ready to share or print.', points: ['PDF, Excel and CSV', 'Monthly student report', 'Consolidated class results'], cta: 'Download Reports' },
];
const MINI = [
  { icon: Library, t: 'Smart Question Bank', d: 'Reusable, versioned questions with answers and media.' },
  { icon: Lock, t: 'Secure Exam Environment', d: 'Full-screen, copy-paste blocking and tab-switch detection.' },
  { icon: MonitorPlay, t: 'Live Classroom Monitoring', d: 'Real-time progress, inactivity alerts and controls.' },
  { icon: Code2, t: 'Inbuilt Coding Compiler', d: 'Python, C, C++, Java, JavaScript and SQL in an isolated sandbox.' },
  { icon: ScanFace, t: 'AI-Assisted Camera Proctoring', d: 'Face, head-movement and gaze estimation that raises review flags.' },
  { icon: FileDown, t: 'Downloadable Reports', d: 'Daily, weekly and semester reports in PDF, Excel and CSV.' },
];

/** Illustration: graduation cap on books, clipboard with ticks and a security shield. */
function FeatureArt() {
  return (
    <svg viewBox="0 0 320 170" className="h-auto w-full max-w-[300px]" aria-hidden>
      <ellipse cx="170" cy="160" rx="140" ry="9" fill="#064E45" opacity=".08" />
      <path d="M40 120c-14-20-6-44 10-52M48 120c-4-22 6-38 20-44" stroke="#4ADE80" strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="52" cy="80" rx="8" ry="4" fill="#4ADE80" transform="rotate(-40 52 80)" /><ellipse cx="66" cy="74" rx="8" ry="4" fill="#22C55E" transform="rotate(-20 66 74)" />
      <rect x="40" y="128" width="120" height="16" rx="4" fill="#087F5B" /><rect x="46" y="112" width="110" height="16" rx="4" fill="#10A37A" /><rect x="44" y="132" width="112" height="4" fill="#E8F7F2" />
      <path d="M100 70l54 20-54 20-54-20z" fill="#101C3D" /><path d="M72 99v12c0 6 13 12 28 12s28-6 28-12V99l-28 11z" fill="#0B1530" />
      <path d="M150 90v20" stroke="#F59E0B" strokeWidth="3" /><circle cx="150" cy="113" r="4" fill="#F59E0B" />
      <rect x="180" y="28" width="86" height="116" rx="10" fill="#fff" stroke="#CBD5E1" strokeWidth="2" /><rect x="206" y="20" width="34" height="14" rx="4" fill="#94A3B8" />
      {[52, 80, 108].map((y) => <g key={y}><circle cx="200" cy={y} r="8" fill="#22C55E" /><path d={`M196 ${y}l3 3 5-6`} stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" /><rect x="214" y={y - 3} width="38" height="6" rx="3" fill="#E2E8F0" /></g>)}
      <path d="M268 92l26 10v18c0 18-12 28-26 34-14-6-26-16-26-34v-18z" fill="#087F5B" stroke="#E8F7F2" strokeWidth="3" />
      <path d="M257 121l8 8 14-16" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Illustration: a small form window with ticked rows and a pointer. */
function WindowArt() {
  return (
    <svg viewBox="0 0 170 130" className="h-auto w-full max-w-[170px]" aria-hidden>
      <path d="M128 12l6-8M140 20l9-3M136 8l3-7" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      <g transform="rotate(-6 85 70)">
        <rect x="18" y="20" width="118" height="96" rx="8" fill="#fff" stroke="#A7C7F0" strokeWidth="2" />
        <rect x="18" y="20" width="118" height="14" rx="8" fill="#DBEAFE" /><circle cx="28" cy="27" r="2.5" fill="#93C5FD" /><circle cx="36" cy="27" r="2.5" fill="#93C5FD" />
        {[48, 66, 84, 102].map((y, i) => <g key={y}><circle cx="34" cy={y} r="5.5" fill={i === 1 ? '#22C55E' : '#fff'} stroke={i === 1 ? '#22C55E' : '#94A3B8'} strokeWidth="1.6" />{i === 1 && <path d={`M31 ${y}l2 2 4-4`} stroke="#fff" strokeWidth="1.8" fill="none" />}<rect x="46" y={y - 3} width={i % 2 ? 70 : 58} height="6" rx="3" fill="#CBD5E1" /></g>)}
      </g>
      <path d="M120 92l26 12-11 3 7 13-6 3-7-13-8 8z" fill="#1F2937" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

/** Proctoring preview: students take their seats one by one, then live statuses appear. Loops. */
function ProctoringAnim() {
  const reduce = useReducedMotion();
  const [t, setT] = useState(reduce ? 20 : 0);
  useEffect(() => { if (reduce) return; const i = setInterval(() => setT((x) => (x >= 22 ? 0 : x + 1)), 450); return () => clearInterval(i); }, [reduce]);
  const seats = 12;
  const joined = Math.min(seats, t);
  const status = (i: number) => {
    if (i >= joined) return 'empty';
    if (t > 14 && i === 4) return 'away';
    if (t > 16 && i === 9) return 'idle';
    if (t > 18 && i === 1) return 'done';
    return t > 12 ? 'writing' : 'ready';
  };
  const C: Record<string, string> = { ready: '#0891B2', writing: '#087F5B', away: '#DC2626', idle: '#D97706', done: '#475569' };
  const alert = t > 16 ? 'Seat 10 inactive for 2 min' : t > 14 ? 'Seat 5 left the exam tab — flagged for review' : t > 12 ? 'Examination started' : `${joined} of ${seats} students joined`;
  return (
    <div className={`${animBox} bg-white/80 p-3 dark:bg-white/[.04]`} aria-label="Animated demonstration of live monitoring">
      <div className="mb-2 flex items-center justify-between text-[11.5px]"><span className="font-semibold text-[#101C3D] dark:text-white">Python Lab Test · {joined}/{seats} joined</span>{t > 12 && <span className="flex items-center gap-1 rounded bg-[#FEE2E2] px-1.5 py-0.5 font-bold text-[#DC2626]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#DC2626]" />LIVE</span>}</div>
      <div className="grid grid-cols-6 gap-1.5 rounded-lg bg-[#FBF6EC] p-2 dark:bg-white/5">
        {Array.from({ length: seats }).map((_, i) => {
          const st = status(i);
          return (
            <div key={i} className="relative flex h-[46px] flex-col items-center justify-end rounded-md bg-white pb-1 transition-shadow duration-300 dark:bg-[#18181B]" style={{ boxShadow: st === 'empty' ? 'inset 0 0 0 1px #E2E8F0' : `inset 0 0 0 1.5px ${C[st]}` }}>
              <AnimatePresence>{st !== 'empty' && <motion.span initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mb-0.5 h-3.5 w-3.5 rounded-full bg-[#C08457]" />}</AnimatePresence>
              <span className="h-1.5 w-8 rounded-sm bg-[#B98A52]" />
              {st !== 'empty' && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full" style={{ background: C[st] }} />}
            </div>
          );
        })}
      </div>
      <AnimatePresence mode="wait"><motion.p key={alert} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`mt-2 flex items-center gap-1.5 text-[11.5px] ${t > 14 ? 'text-[#B45309]' : 'text-[#475569] dark:text-[#A1A1AA]'}`}>{t > 14 ? <AlertTriangle className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}{alert}</motion.p></AnimatePresence>
    </div>
  );
}

/** Coding preview: the answer is typed out, then each test case passes. Loops. */
const CODE_LINES = ['def is_palindrome(s):', '    s = s.lower()', '    return s == s[::-1]', '', 'print(is_palindrome(input()))'];
function CodingAnim() {
  const reduce = useReducedMotion();
  const full = CODE_LINES.join('\n');
  const [n, setN] = useState(reduce ? full.length + 40 : 0);
  useEffect(() => { if (reduce) return; const i = setInterval(() => setN((x) => (x > full.length + 44 ? 0 : x + 1)), 55); return () => clearInterval(i); }, [reduce, full.length]);
  const typed = full.slice(0, n);
  const after = n - full.length; // ticks after typing finished
  const tests = ['Sample 1', 'Sample 2', 'Hidden 1', 'Hidden 2'];
  const kw = (l: string) => l.replace(/\b(def|return|print|input)\b/g, '\u0001$1\u0002');
  return (
    <div className={`${animBox} bg-[#0F172A] font-mono text-[11.5px] leading-5 text-[#E2E8F0]`} aria-label="Animated demonstration of the coding compiler">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-1.5 text-[10px] text-white/60"><span className="h-2 w-2 rounded-full bg-[#EF4444]" /><span className="h-2 w-2 rounded-full bg-[#F59E0B]" /><span className="h-2 w-2 rounded-full bg-[#22C55E]" /><span className="ml-2">solution.py · Python 3</span>{after > 4 && <span className="ml-auto rounded bg-[#087F5B] px-1.5 text-[9.5px] font-semibold text-white">Running tests…</span>}</div>
      <pre className="h-[112px] whitespace-pre-wrap px-3 py-2">{kw(typed).split(/(\u0001[^\u0002]*\u0002?)/).map((part, i) => part.startsWith('\u0001') ? <span key={i} className="text-[#67E8F9]">{part.replace(/[\u0001\u0002]/g, '')}</span> : <span key={i}>{part}</span>)}{after < 0 && <span className="inline-block h-[14px] w-[7px] translate-y-[2px] animate-pulse bg-[#E2E8F0]" />}</pre>
      <div className="grid grid-cols-2 gap-1 border-t border-white/10 px-3 py-2">
        {tests.map((tc, i) => {
          const done = after > 8 + i * 6;
          return <p key={tc} className={`flex items-center gap-1.5 transition-opacity duration-300 ${done ? 'opacity-100' : 'opacity-40'}`}>{done ? <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> : <Timer className="h-3.5 w-3.5 text-white/50" />}{tc}<span className="ml-auto text-white/50">{done ? 'passed' : '…'}</span></p>;
        })}
      </div>
    </div>
  );
}

/** Small looping clock for the feature animations (stops for reduced motion at the final frame). */
function useLoop(steps: number, ms: number) {
  const reduce = useReducedMotion();
  const [t, setT] = useState(reduce ? steps - 1 : 0);
  useEffect(() => { if (reduce) return; const i = setInterval(() => setT((x) => (x >= steps - 1 ? 0 : x + 1)), ms); return () => clearInterval(i); }, [reduce, steps, ms]);
  return t;
}
const animBox = 'h-[204px] overflow-hidden rounded-xl';

/** Assessment: questions are added one by one, then the join code is generated. */
function AssessmentAnim() {
  const t = useLoop(9, 650);
  const qs = [['Fill-in', 'A relation in 2NF with no transitive dependency is in ___'], ['SQL', 'Students with marks above the class average'], ['Coding', 'Return True if a string is a palindrome']];
  return (
    <div className={`${animBox} bg-white/80 p-3 dark:bg-white/[.04]`} aria-label="Animated demonstration of creating a test">
      <div className="flex items-center justify-between rounded-lg border border-[#D7EDE5] bg-white px-3 py-2 dark:border-[#2F2F34] dark:bg-[#18181B]">
        <span className="text-[12px] font-semibold text-[#101C3D] dark:text-white">Unit 3 Quiz — DBMS</span>
        {t >= 5 ? <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded bg-[#E8F7F2] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#064E45] dark:bg-white/10 dark:text-[#6EE7B7]">Code: AITR2031</motion.span> : <span className="text-[11px] text-[#94A3B8]">Adding questions…</span>}
      </div>
      <div className="mt-2 space-y-1.5">
        {qs.map(([ty, q], i) => (
          <div key={q} className={`flex items-center gap-2 rounded-lg px-3 py-1.5 transition-all duration-500 ${t > i ? 'translate-x-0 bg-white opacity-100 dark:bg-[#18181B]' : '-translate-x-3 opacity-0'}`}>
            <span className="w-14 shrink-0 rounded bg-[#E0F2FE] px-1 py-0.5 text-center text-[10px] font-semibold text-[#0891B2] dark:bg-white/10 dark:text-[#67E8F9]">{ty}</span>
            <span className="min-w-0 truncate text-[12px] text-[#334155] dark:text-[#D4D4D8]">{q}</span>
            <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-[#087F5B]" />
          </div>
        ))}
      </div>
      <p className={`mt-2 flex items-center gap-1.5 text-[11.5px] transition-opacity duration-500 ${t >= 6 ? 'text-[#087F5B] opacity-100' : 'opacity-0'}`}><CheckCircle2 className="h-3.5 w-3.5" /> Published — students can join with the code</p>
    </div>
  );
}

/** Security: full screen on, a paste is blocked, the student leaves full screen and the 10-second timer runs, then returns. */
function SecurityAnim() {
  const t = useLoop(14, 600);
  const left = t >= 6 && t <= 10;
  const secs = Math.max(0, 10 - (t - 6) * 2);
  return (
    <div className={`${animBox} relative bg-[#0F172A] p-3 text-white`} aria-label="Animated demonstration of examination security">
      <div className="pointer-events-none absolute inset-0 flex flex-wrap content-around justify-around opacity-[0.07]" aria-hidden>{Array.from({ length: 6 }).map((_, i) => <span key={i} className="-rotate-12 text-[11px] font-semibold">Riya S. · 0827CS231044</span>)}</div>
      <div className="relative flex items-center justify-between text-[11px]"><span className="font-semibold">Q4 of 10 · Numerical</span><span className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${left ? 'bg-[#DC2626]' : 'bg-[#087F5B]'}`}>{left ? <><MonitorX className="h-3 w-3" /> Full screen left</> : <><Maximize className="h-3 w-3" /> Full screen on</>}</span></div>
      <div className="relative mt-2 rounded-lg bg-white/[.06] p-2.5 text-[11.5px] text-white/80">A train covers 180 km in 4 hours. Find its speed.<div className="mt-1.5 h-6 rounded border border-white/15 bg-white/[.04] px-2 font-mono leading-6 text-white/90">45{t < 6 && <span className="ml-0.5 inline-block h-3 w-[6px] animate-pulse bg-white/70 align-middle" />}</div></div>
      <div className="relative mt-2 space-y-1.5 text-[11.5px]">
        <p className={`flex items-center gap-1.5 rounded-md bg-[#D97706]/20 px-2 py-1 text-[#FCD34D] transition-opacity duration-300 ${t >= 2 && t < 6 ? 'opacity-100' : 'opacity-0'}`}><ClipboardX className="h-3.5 w-3.5" /> Paste blocked — attempt logged</p>
        <p className={`-mt-[30px] flex items-center gap-1.5 rounded-md px-2 py-1 transition-all duration-300 ${left ? 'bg-[#DC2626]/25 text-[#FCA5A5] opacity-100' : t > 10 ? 'bg-[#087F5B]/30 text-[#86EFAC] opacity-100' : 'opacity-0'}`}>{left ? <><Timer className="h-3.5 w-3.5" /> Return within {secs}s or the paper is submitted</> : <><CheckCircle2 className="h-3.5 w-3.5" /> Back in full screen — flagged for teacher review</>}</p>
      </div>
      <p className="absolute bottom-2 left-3 text-[10px] text-white/45">Personal watermark · settings chosen per test</p>
    </div>
  );
}

/** Analytics: bars grow, an average line appears, then the class figures count up. */
function AnalyticsAnim() {
  const t = useLoop(10, 600);
  const bars = [52, 61, 58, 70, 74, 82];
  const shown = Math.min(bars.length, t);
  return (
    <div className={`${animBox} bg-white/80 p-3 dark:bg-white/[.04]`} aria-label="Animated demonstration of analytics">
      <div className="flex items-center justify-between text-[11.5px]"><span className="font-semibold text-[#101C3D] dark:text-white">Class average per test</span><span className="text-[#64748B] dark:text-[#A1A1AA]">B.Tech CSE · Sec A</span></div>
      <div className="relative mt-2 flex h-[104px] items-end gap-2.5 border-b border-[#E2E8F0] px-1 dark:border-[#2F2F34]">
        {bars.map((h, i) => <span key={i} className="flex-1 rounded-t bg-gradient-to-t from-[#064E45] to-[#10A37A] transition-[height] duration-500 ease-out" style={{ height: i < shown ? `${h}%` : '2%' }} />)}
        <svg className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500 ${t >= 7 ? 'opacity-100' : 'opacity-0'}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><polyline points="8,48 25,39 42,42 58,30 75,26 92,18" fill="none" stroke="#0891B2" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        {[['Average', `${t >= 8 ? 66 : t >= 7 ? 41 : 0}%`], ['Top topic', t >= 8 ? 'SQL Joins' : '—'], ['Needs work', t >= 8 ? 'Normal forms' : '—']].map(([k, v]) => <div key={k} className="rounded-md bg-[#E8F7F2] px-1 py-1 dark:bg-white/[.06]"><p className="text-[10px] text-[#64748B] dark:text-[#A1A1AA]">{k}</p><p className="truncate text-[12px] font-semibold text-[#064E45] dark:text-[#6EE7B7]">{v}</p></div>)}
      </div>
    </div>
  );
}

/** Reports: the report is prepared, then PDF, Excel and CSV files arrive one by one. */
function ReportsAnim() {
  const t = useLoop(11, 550);
  const pct = Math.min(100, t * 25);
  const files: [string, string, string][] = [['Monthly report — Nov 2026.pdf', 'PDF', '#DC2626'], ['Class results — Sec A.xlsx', 'XLSX', '#087F5B'], ['Marks export.csv', 'CSV', '#0891B2']];
  return (
    <div className={`${animBox} bg-white/80 p-3 dark:bg-white/[.04]`} aria-label="Animated demonstration of report downloads">
      <div className="flex items-center justify-between text-[11.5px]"><span className="font-semibold text-[#101C3D] dark:text-white">Monthly Student Report</span><span className="text-[#64748B] dark:text-[#A1A1AA]">{pct < 100 ? `Preparing… ${pct}%` : 'Ready'}</span></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#087F5B] to-[#0891B2] transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
      <div className="mt-3 space-y-1.5">
        {files.map(([n, f, c], i) => (
          <div key={n} className={`flex items-center gap-2.5 rounded-lg bg-white px-3 py-1.5 transition-all duration-500 dark:bg-[#18181B] ${t >= 5 + i * 2 ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}>
            <span className="w-10 shrink-0 rounded py-0.5 text-center text-[9.5px] font-bold text-white" style={{ background: c }}>{f}</span>
            <span className="min-w-0 truncate text-[12px] text-[#334155] dark:text-[#D4D4D8]">{n}</span>
            <FileDown className="ml-auto h-4 w-4 shrink-0 text-[#64748B]" />
          </div>
        ))}
      </div>
    </div>
  );
}

function FeatureShowcase() {
  const [tab, setTab] = useState(0);
  const t = TABS[tab];
  return (
    <section id="features" className="relative scroll-mt-16 overflow-hidden bg-gradient-to-b from-[#F6FBF9] to-white py-16 dark:from-[#141716] dark:to-[#121212]">
      <div className="mx-auto max-w-7xl px-4 lg:px-8">
        <div className="grid items-center gap-6 lg:grid-cols-[1fr_300px]">
          <Reveal className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D5ECE4] bg-white px-3 py-1 text-[12px] font-semibold text-[#064E45] dark:border-[#2F2F34] dark:bg-white/5 dark:text-[#8FE3C4]"><Layers className="h-3.5 w-3.5" /> Platform Features</span>
            <h2 className="mt-4 text-[32px] font-extrabold leading-tight tracking-tight text-[#101C3D] lg:text-[38px] dark:text-white">All-in-One <span className="text-[#087F5B] dark:text-[#4ADE9F]">Assessment Platform</span></h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[#475569] dark:text-[#A1A1AA]">A secure, intelligent and scalable solution to create, conduct, monitor and evaluate examinations — all in one place.</p>
            <span className="mt-4 block h-1 w-28 rounded-full bg-gradient-to-r from-[#064E45] to-[#4ADE80]" aria-hidden />
          </Reveal>
          <div className="hidden justify-end lg:flex"><FeatureArt /></div>
        </div>

        <div className="mt-8 grid min-w-0 gap-4 lg:grid-cols-[200px_minmax(0,1.05fr)_minmax(0,1.35fr)]">
          <div className="flex gap-1 overflow-x-auto rounded-2xl bg-gradient-to-b from-[#064E45] to-[#04332E] p-2 lg:flex-col lg:overflow-visible" role="tablist" aria-label="Feature areas">
            {TABS.map((x, i) => (
              <button key={x.k} role="tab" aria-selected={tab === i} onClick={() => setTab(i)} className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition ${tab === i ? 'bg-[#E8F7F2] text-[#064E45] shadow-sm' : 'text-white/85 hover:bg-white/10'}`}>
                <x.icon className="h-4 w-4 shrink-0" strokeWidth={1.8} /><span className="flex-1">{x.k}</span>{tab === i && <ChevronRight className="hidden h-4 w-4 lg:block" />}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={t.k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }} className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#D5ECE4] bg-gradient-to-br from-white to-[#E8F7F2] p-6 shadow-[0_8px_24px_rgba(6,78,69,0.08)] lg:h-[556px] dark:border-[#2F2F34] dark:from-[#1C1C1F] dark:to-[#18201D]" role="tabpanel">
              <div className="flex items-center gap-3">
                <span className="inline-flex shrink-0 rounded-xl bg-[#D1FAE5] p-2.5 text-[#087F5B] dark:bg-white/10 dark:text-[#4ADE9F]"><t.icon className="h-6 w-6" strokeWidth={1.8} /></span>
                <h3 className="text-[19px] font-bold leading-snug text-[#101C3D] dark:text-white">{t.t}</h3>
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[#475569] lg:min-h-[66px] dark:text-[#A1A1AA]">{t.d}</p>
              <ul className="mt-3 space-y-1.5 lg:min-h-[96px]">{t.points.map((pt) => <li key={pt} className="flex items-start gap-2 text-[13.5px] text-[#334155] dark:text-[#D4D4D8]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#087F5B]" />{pt}</li>)}</ul>
              <div className="mt-4">{(() => { const A = [AssessmentAnim, ProctoringAnim, CodingAnim, SecurityAnim, AnalyticsAnim, ReportsAnim][tab]; return <A />; })()}</div>
              <Link href="/login" className="mt-auto inline-flex w-fit items-center gap-2 self-start rounded-lg bg-[#064E45] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#053D36] max-lg:mt-5">{t.cta} <ArrowRight className="h-4 w-4" /></Link>
            </motion.div>
          </AnimatePresence>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {MINI.map((m, i) => (
              <Reveal key={m.t} delay={i * 0.04} className="group relative min-w-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#BFE6D7] hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)] dark:border-[#2F2F34] dark:bg-[#1C1C1F]">
                <span className="inline-flex rounded-lg bg-[#E0F2FE] p-2 text-[#0891B2] dark:bg-white/10 dark:text-[#67E8F9]"><m.icon className="h-5 w-5" strokeWidth={1.8} /></span>
                <h4 className="mt-2.5 text-[14px] font-bold leading-snug text-[#101C3D] dark:text-white">{m.t}</h4>
                <p className="mt-1 text-[12.5px] leading-snug text-[#64748B] dark:text-[#A1A1AA]">{m.d}</p>
                <span className="pointer-events-none absolute bottom-0 right-0 h-1 w-full origin-left scale-x-0 bg-gradient-to-r from-[#087F5B] to-[#0891B2] transition-transform duration-300 group-hover:scale-x-100" aria-hidden />
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ================= How it works: one connected timeline ================= */
const STEPS = [
  { t: 'Teacher Creates Assessment', d: 'Questions, rules and security settings in one short form.', icon: ClipboardList2 },
  { t: 'Unique Exam Code Generated', d: 'A secure code links students to exactly this assessment.', icon: KeyRound },
  { t: 'Student Joins Assessment', d: 'The student signs in and enters the code to join.', icon: UserCheck },
  { t: 'System Verification', d: 'Identity, browser and, where required, camera are checked.', icon: ScanFace },
  { t: 'Secure Examination', d: 'Full-screen, protected answer boxes and personal watermark.', icon: Lock },
  { t: 'Live Proctoring', d: 'The teacher sees every desk live and gets instant alerts.', icon: Radar, live: true },
  { t: 'Automatic Evaluation', d: 'Objective answers and code are marked automatically.', icon: FileCheck2 },
  { t: 'Reports and Analytics', d: 'Results, grades, leaderboards and downloadable reports.', icon: BarChart3 },
];

function FlowStep({ st, i, state }: { st: (typeof STEPS)[number]; i: number; state: 'done' | 'active' | 'todo' }) {
  const on = state !== 'todo';
  return (
    <div className="relative flex min-w-0 flex-col items-center px-2 text-center">
      <span className="relative z-10 flex h-14 w-14 items-center justify-center">
        {state === 'active' && <span className="absolute inset-0 animate-ping rounded-full bg-[#087F5B]/30 motion-reduce:hidden" aria-hidden />}
        <span className={`relative flex h-14 w-14 items-center justify-center rounded-full border-2 transition-all duration-500 ${state === 'active' ? 'scale-110 border-[#087F5B] bg-[#087F5B] text-white shadow-[0_0_0_6px_rgba(8,127,91,0.15),0_10px_24px_rgba(8,127,91,0.35)]' : on ? 'border-[#087F5B] bg-[#E8F7F2] text-[#064E45] dark:bg-[#12302A] dark:text-[#6EE7B7]' : 'border-[#CBD5E1] bg-white text-[#94A3B8] dark:border-[#3F3F46] dark:bg-[#18181B]'} shadow-[0_0_0_6px_rgba(232,247,242,1)] dark:shadow-[0_0_0_6px_rgba(20,25,23,1)]`}>
          <st.icon className="h-6 w-6" strokeWidth={1.7} />
        </span>
        <span className={`absolute -left-1 -top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white transition-colors duration-500 ${on ? 'bg-[#064E45]' : 'bg-[#94A3B8]'}`}>{i + 1}</span>
        {st.live && <span className="absolute -right-3 -top-1 z-10 rounded bg-[#DC2626] px-1 text-[8px] font-bold leading-[14px] text-white">LIVE</span>}
      </span>
      <p className={`mt-3 text-[14.5px] font-semibold leading-snug transition-colors duration-500 ${state === 'active' ? 'text-[#087F5B] dark:text-[#4ADE9F]' : on ? 'text-[#101C3D] dark:text-white' : 'text-[#64748B] dark:text-[#A1A1AA]'}`}>{st.t}</p>
      <p className={`mt-1 max-w-[230px] text-[12.5px] leading-snug transition-opacity duration-500 ${on ? 'text-[#64748B] opacity-100 dark:text-[#A1A1AA]' : 'text-[#94A3B8] opacity-70'}`}>{st.d}</p>
    </div>
  );
}

/** Animated flow: the line fills step by step (row 1 left → right, a U-turn, row 2 right → left), a glowing dot leads it
 *  and the step it reaches lights up. Loops; shows the finished flow for people who prefer reduced motion. */
function HowItWorks() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(reduce ? 7 : -1);
  useEffect(() => {
    if (reduce) return;
    const el = ref.current;
    let timer: any;
    let started = false;
    const run = () => { setActive(0); timer = setInterval(() => setActive((a) => (a >= 9 ? 0 : a + 1)), 1300); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started) { started = true; run(); } }, { threshold: 0.3 });
    if (el) io.observe(el);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [reduce]);
  const a = Math.min(active, 7); // indices 8–9 = short pause on the finished flow before looping
  const pos = [12.5, 37.5, 62.5, 87.5];
  const row1Fill = a < 0 ? 0 : a < 4 ? pos[a] - 12.5 : 87.5; // % of width, from 12.5%
  const turned = a >= 4;
  const row2Fill = a < 4 ? 0 : 100 - pos[3 - (a - 4)]; // % of width, from the right edge
  const state = (i: number) => (i < a ? 'done' : i === a ? 'active' : 'todo') as 'done' | 'active' | 'todo';
  const ease = 'transition-[width] duration-[1100ms] ease-in-out';
  const row2 = STEPS.slice(4).map((s, k) => ({ s, i: k + 4 })).reverse(); // 8 7 6 5 from left to right
  return (
    <section id="how" className="scroll-mt-16 bg-gradient-to-b from-white to-[#E8F7F2] py-14 dark:from-[#121212] dark:to-[#141917]">
      <div className="mx-auto max-w-7xl px-4 lg:px-8">
        <Reveal className="text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#087F5B] dark:text-[#4ADE9F]">How it works</p>
          <h2 className="mt-2 text-[28px] font-bold tracking-tight text-[#101C3D] lg:text-[32px] dark:text-white">From exam code to report, in eight connected steps</h2>
        </Reveal>

        <div ref={ref}>
          {/* wide screens: snake flow */}
          <div className="relative mt-10 hidden lg:block">
            {/* track */}
            <span className="absolute left-[12.5%] right-0 top-[27px] h-[2px] rounded bg-[#CDEBE0] dark:bg-[#2F2F34]" aria-hidden />
            <span className="absolute left-[12.5%] right-0 top-[238px] h-[2px] rounded bg-[#CDEBE0] dark:bg-[#2F2F34]" aria-hidden />
            <svg className="pointer-events-none absolute -right-3 top-[27px] h-[212px] w-10 overflow-visible" viewBox="0 0 40 212" fill="none" aria-hidden>
              <path d="M0 1 H8 A24 24 0 0 1 32 25 V187 A24 24 0 0 1 8 211 H0" stroke="#CDEBE0" strokeWidth="2" className="dark:stroke-[#2F2F34]" />
              <motion.path d="M0 1 H8 A24 24 0 0 1 32 25 V187 A24 24 0 0 1 8 211 H0" stroke="#0891B2" strokeWidth="2.5" initial={false} animate={{ pathLength: turned ? 1 : 0 }} transition={{ duration: 0.6, ease: 'easeInOut' }} />
            </svg>
            {/* fill, row 1 */}
            <span className={`absolute left-[12.5%] top-[26px] h-[4px] rounded bg-gradient-to-r from-[#087F5B] to-[#0891B2] ${ease}`} style={{ width: `${row1Fill}%` }} aria-hidden>
              {a >= 0 && a < 4 && <span className="absolute -right-1.5 -top-[4px] h-3 w-3 rounded-full bg-[#0891B2] shadow-[0_0_0_4px_rgba(8,145,178,0.25),0_0_14px_rgba(8,145,178,0.8)]" />}
            </span>
            {/* fill, row 2 (grows leftwards) */}
            <span className={`absolute right-0 top-[237px] h-[4px] rounded bg-gradient-to-l from-[#0891B2] to-[#087F5B] ${ease}`} style={{ width: `${row2Fill}%` }} aria-hidden>
              {a >= 4 && a < 7 && <span className="absolute -left-1.5 -top-[4px] h-3 w-3 rounded-full bg-[#087F5B] shadow-[0_0_0_4px_rgba(8,127,91,0.25),0_0_14px_rgba(8,127,91,0.8)]" />}
            </span>
            <ol className="grid grid-cols-4 gap-y-[56px]">
              {STEPS.slice(0, 4).map((st, i) => <li key={st.t} className="h-[155px]"><FlowStep st={st} i={i} state={state(i)} /></li>)}
              {row2.map(({ s, i }) => <li key={s.t} className="h-[155px]"><FlowStep st={s} i={i} state={state(i)} /></li>)}
            </ol>
          </div>

          {/* smaller screens: two-column flow, same step-by-step highlight */}
          <ol className="mt-8 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-4 lg:hidden">
            {STEPS.map((st, i) => <li key={st.t}><FlowStep st={st} i={i} state={state(i)} /></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ================= Examination security: dark, connected ================= */
const CONTROLS = [
  { icon: Maximize, t: 'Mandatory full-screen mode', d: 'Strict assessments start only in full screen.' },
  { icon: Timer, t: '10-second return rule', d: 'Leaving full screen locks the paper; it is submitted if the student does not return in time — enforced on the server.' },
  { icon: ClipboardX, t: 'Copy-paste restrictions', d: 'Blocked in every answer box and the code editor; each attempt is logged.' },
  { icon: MonitorX, t: 'Tab-switch detection', d: 'Leaving the exam page is detected, timed and reported live.' },
  { icon: Eye, t: 'Head movement detection', d: 'Approximate head direction and gaze, processed on the student’s own device.' },
  { icon: Video, t: 'Webcam monitoring', d: 'Optional live view — or only for flagged students, to save bandwidth.' },
  { icon: ShieldCheck, t: 'Optional Safe Exam Browser', d: 'Device-level lockdown when an exam needs it.' },
];

function ProctorPreview() {
  return (
    <div className="relative min-w-0" aria-label="Illustration of the teacher's proctoring view">
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0B1530]/90 shadow-[0_24px_50px_rgba(0,0,0,0.35)] backdrop-blur">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <p className="text-[12.5px] font-semibold text-white">Student panel · Riya S.</p>
          <span className="flex items-center gap-1 rounded bg-[#DC2626]/90 px-1.5 py-0.5 text-[10px] font-bold text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />LIVE</span>
        </div>
        <div className="grid min-w-0 gap-3 p-4 sm:grid-cols-[150px_minmax(0,1fr)]">
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-gradient-to-b from-[#1E293B] to-[#0F172A]" aria-hidden>
            <svg viewBox="0 0 120 90" className="absolute inset-0 h-full w-full"><circle cx="60" cy="38" r="15" fill="#C08457" /><path d="M45 34c2-14 28-14 30 0-6-6-24-6-30 0z" fill="#2A1C13" /><path d="M32 90c4-22 52-22 56 0z" fill="#087F5B" /><path d="M40 18h8M40 18v8M80 18h-8M80 18v8M40 60h8M40 60v-8M80 60h-8M80 60v-8" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" /></svg>
            <span className="absolute bottom-1.5 left-1.5 rounded bg-black/50 px-1.5 text-[9px] text-white/80">Face detected</span>
          </div>
          <ul className="min-w-0 space-y-2 text-[12px]">
            <li className="flex items-center gap-2 rounded-md bg-white/[.05] px-2.5 py-1.5 text-white/85"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" /> Full screen active</li>
            <li className="flex items-center gap-2 rounded-md bg-[#DC2626]/15 px-2.5 py-1.5 text-[#FCA5A5]"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Tab switch · 6 s — flagged for review</li>
            <li className="flex items-center gap-2 rounded-md bg-white/[.05] px-2.5 py-1.5 text-white/85"><Timer className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" /> Question 6 of 8 · autosaved</li>
          </ul>
        </div>
      </div>
      {/* shield */}
      <svg viewBox="0 0 80 92" className="absolute -bottom-9 -right-5 h-24 w-20 drop-shadow-[0_10px_20px_rgba(8,127,91,0.45)]" aria-hidden>
        <defs><linearGradient id="shg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#10B981" /><stop offset="1" stopColor="#0891B2" /></linearGradient></defs>
        <path d="M40 4l32 12v24c0 24-14 38-32 46C22 78 8 64 8 40V16z" fill="url(#shg)" stroke="#A7F3D0" strokeWidth="2" />
        <rect x="28" y="40" width="24" height="18" rx="3" fill="#fff" /><path d="M33 40v-5a7 7 0 0 1 14 0v5" stroke="#fff" strokeWidth="3.5" fill="none" /><circle cx="40" cy="49" r="2.5" fill="#087F5B" />
      </svg>
    </div>
  );
}

function SecuritySection() {
  return (
    <section id="security" className="relative scroll-mt-16 overflow-hidden bg-gradient-to-br from-[#101C3D] via-[#0C2A3A] to-[#064E45] py-16 text-white">
      {/* subtle technical grid */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:32px_32px]" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-4 lg:px-8">
        <div className="grid min-w-0 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <Reveal>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">Examination security</p>
              <h2 className="mt-2 text-[30px] font-bold leading-tight tracking-tight lg:text-[34px]">Protection you set for each assessment</h2>
              <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-white/75">Every test has its own security settings — from a quick class quiz to an end-semester exam. Detection raises <b className="font-semibold text-white">review flags for the teacher</b>; it never decides that a student cheated.</p>
            </Reveal>
            <ol className="relative mt-8">
              <span className="absolute bottom-5 left-[17px] top-5 w-px bg-gradient-to-b from-[#10B981] via-[#22D3EE] to-transparent" aria-hidden />
              {CONTROLS.map((c, i) => (
                <Reveal key={c.t} delay={i * 0.04} className="relative flex items-start gap-4 py-2.5">
                  <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/40 bg-[#0B1F2E] text-[#6EE7B7]"><c.icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
                  <div className="min-w-0"><p className="text-[14.5px] font-semibold">{c.t}</p><p className="text-[13px] leading-snug text-white/65">{c.d}</p></div>
                </Reveal>
              ))}
            </ol>
          </div>
          <Reveal x={16} className="min-w-0 lg:sticky lg:top-24 lg:mt-14">
            <ProctorPreview />
            <div className="mt-5 grid grid-cols-2 gap-3 text-[12.5px]">
              <div className="rounded-lg border border-white/10 bg-white/[.04] px-3 py-2.5"><p className="font-semibold text-[#6EE7B7]">Configured per test</p><p className="mt-0.5 text-white/65">Teachers choose Basic, Standard or Strict.</p></div>
              <div className="rounded-lg border border-white/10 bg-white/[.04] px-3 py-2.5"><p className="font-semibold text-[#67E8F9]">Flags, not verdicts</p><p className="mt-0.5 text-white/65">Flags never cut marks; the teacher reviews.</p></div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** Scroll-reveal wrapper (respects reduced motion through framer-motion's defaults). */
function Reveal({ children, className, delay = 0, x = 0 }: { children: React.ReactNode; className?: string; delay?: number; x?: number }) {
  const reduce = useReducedMotion();
  return <motion.div className={className} initial={reduce ? false : { opacity: 0, y: x ? 0 : 14, x }} whileInView={{ opacity: 1, y: 0, x: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.45, delay, ease: 'easeOut' }}>{children}</motion.div>;
}

/** A drawn laptop whose screen shows a miniature portal window with the live examination hall animation. */
function Laptop({ children }: { children: React.ReactNode }) {
  const menu = ['Dashboard', 'Exams', 'Question Bank', 'Live Monitoring', 'Reports', 'Users', 'Settings'];
  // A real 3D laptop: the lid stands slightly tilted back, the base lies flat in front of it and we look from above-left.
  return (
    <div className="relative mx-auto w-full max-w-[600px] pb-[17%] [perspective:2200px] [filter:drop-shadow(-20px_40px_40px_rgba(15,23,42,0.28))]" aria-label="Laptop showing a demonstration of the live examination room">
      <div className="relative [transform-style:preserve-3d] [transform:rotateX(-20deg)_rotateY(-24deg)] motion-reduce:[transform:none]">
        {/* lid */}
        <div className="relative [transform-origin:bottom] [transform:rotateX(10deg)] motion-reduce:[transform:none]">
          <div className="rounded-t-[18px] rounded-b-[4px] bg-gradient-to-br from-[#E8EAED] via-[#C9CDD3] to-[#A3A8B0] p-[3px]">
            <div className="rounded-t-[15px] rounded-b-[2px] bg-[#0B0B0D] p-[9px] pb-[12px]">
              <div className="mx-auto mb-1 h-[5px] w-[5px] rounded-full bg-[#2E2E33]" />
              <div className="relative flex overflow-hidden rounded-[3px] bg-white">
                <aside className="hidden w-[22%] shrink-0 flex-col bg-[#064E45] py-2 text-white sm:flex">
                  <div className="mx-2 mb-2 flex items-center justify-center gap-1 rounded bg-white px-1 py-1"><Logo which="aitr" height={9} /><Logo which="gog" height={10} /></div>
                  {menu.map((m, i) => <span key={m} className={`mx-1.5 truncate rounded px-1.5 py-[3px] text-[8px] ${i === 3 ? 'bg-white/20 font-semibold' : 'text-white/80'}`}>{m}</span>)}
                </aside>
                <div className="min-w-0 flex-1 bg-[#F5F7FA] p-1.5">{children}</div>
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.04)_26%,transparent_40%)]" aria-hidden />
              </div>
            </div>
          </div>
        </div>
        {/* base: lies flat, its far edge meets the hinge */}
        <div className="absolute left-[-4%] top-full w-[108%] [transform-origin:top] [transform-style:preserve-3d] [transform:rotateX(90deg)] motion-reduce:hidden" aria-hidden>
          <div className="rounded-b-[22px] rounded-t-[6px] bg-gradient-to-b from-[#D5D8DD] via-[#E6E8EB] to-[#F1F2F4] px-[8%] pb-[5%] pt-[4%]">
            <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-[4px] rounded-md bg-[#C3C7CD] p-[5px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.15)]">
              {Array.from({ length: 14 * 4 }).map((_, i) => <span key={i} className="aspect-[1.45/1] rounded-[3px] bg-gradient-to-b from-[#36363C] to-[#1F1F23]" />)}
              <span className="col-span-3 rounded-[3px] bg-gradient-to-b from-[#36363C] to-[#1F1F23]" /><span className="col-span-8 aspect-[11/1] rounded-[3px] bg-gradient-to-b from-[#36363C] to-[#1F1F23]" /><span className="col-span-3 rounded-[3px] bg-gradient-to-b from-[#36363C] to-[#1F1F23]" />
            </div>
            <div className="mx-auto mt-[3.5%] aspect-[2.1/1] w-[34%] rounded-lg bg-gradient-to-b from-[#DFE1E5] to-[#D3D6DB] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.07)]" />
          </div>
          {/* front edge (thickness) */}
          <div className="absolute inset-x-[1.5%] top-[calc(100%-1px)] h-[12px] rounded-b-[10px] bg-gradient-to-b from-[#AEB3BA] to-[#7D838C] [transform-origin:top] [transform:rotateX(-90deg)]" />
        </div>
      </div>
    </div>
  );
}

/** Landing-page animation of the Virtual Examination Hall — clearly labelled demonstration data, never real monitoring. */
const DEMO_NAMES = ['Aarav S.', 'Diya M.', 'Kabir P.', 'Isha N.', 'Rohan G.', 'Ananya S.', 'Vihaan S.', 'Saanvi V.', 'Arjun J.', 'Meera I.', 'Kavya G.', 'Tushar R.', 'Riya S.', 'Aditya M.', 'Neha P.', 'Pranav N.', 'Sneha G.', 'Yash S.'];
function HeroPreview() {
  const [t, setT] = useState(0);
  const [base] = useState(() => Date.now());
  useEffect(() => { const i = setInterval(() => setT((x) => (x >= 34 ? 0 : x + 1)), 650); return () => clearInterval(i); }, []);
  const now = base + t * 650;
  const joined = Math.min(18, t);
  const rows = DEMO_NAMES.slice(0, joined).map((name, i) => {
    const running = t > 20;
    const st: any = { attemptId: `demo-${i}`, studentId: `demo-${i}`, name, rollNumber: `DEMO-${String(i + 1).padStart(2, '0')}`, joinedAt: new Date(base + (i + 1) * 650 - 400).toISOString(), status: running ? 'IN_PROGRESS' : 'READY', admitted: true, connection: 'ONLINE', counters: { flags: 0 }, attempted: 1 };
    if (running && i === 4) Object.assign(st, { lastAwayAt: new Date(now - 2000).toISOString(), counters: { flags: 1 } });
    if (running && i === 8) Object.assign(st, { inactive: true, inactiveSince: new Date(now - 125000).toISOString() });
    if (running && i === 12 && t > 24) Object.assign(st, { status: 'SECURITY_LOCKED', fullscreen: { violationActive: true, deadlineAt: new Date(base + 34 * 650).toISOString() }, counters: { flags: 1 } });
    if (running && i === 15 && t > 27) st.status = 'SUBMITTED';
    if (running && i === 2 && t > 29) st.connection = 'OFFLINE';
    return st;
  });
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-[#E2E8F0] bg-white p-2" aria-label="Demonstration preview of the virtual examination hall">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold text-indigo-navy">Python Lab Test — B.Tech CSE · Sec A</p>
          <p className="text-[9px] text-ink-muted">Students joined: <b className="text-indigo-navy">{joined}/20</b></p>
        </div>
        <div className="flex items-center gap-2">
          {t > 20 && <span className="flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-[#E02424]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#E02424]" />LIVE</span>}
          <Badge tone="amber" className="text-[9px]">Demo preview</Badge>
        </div>
      </div>
      <VirtualClassroom compact rows={rows} capacity={20} now={now} boardText="PYTHON LAB TEST — Join Code: DEMO — 40 Minutes — All the Best" teacherName="Prof. Demo" live={t > 20} zoom={1} statusFilter={null} search="" onOpen={() => undefined} />
      <p className="mt-1 px-1 text-[8px] text-ink-muted">Animated demonstration with sample names.</p>
    </div>
  );
}