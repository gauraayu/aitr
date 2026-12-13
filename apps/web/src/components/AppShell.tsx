'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard, School, Users, Library, ClipboardList, Radar, FileCheck2, BarChart3, FileText, Settings, Building2, UserCog, Layers, ScrollText, KeyRound,
  CalendarClock, History, Award, TrendingUp, User, Bell, LogOut, Menu, X, Activity, MonitorCheck, ChevronDown, ChevronRight, Trophy, GraduationCap, ShieldAlert, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { BrandLogos, Logo, PartnerMark, PLATFORM } from './Brand';
import { ThemeToggle } from './ThemeToggle';
import { useAuth, useRequireRole, type Me } from '@/lib/auth';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { fmtDateTime, ROLE_LABEL } from '@/lib/format';
import { cx, LoadingBlock } from './ui';

type Item = { href: string; label: string; icon: any; children?: { href: string; label: string }[] };
/** Short sidebar: 6–7 main items per role. Related pages sit inside a group and open only when that group is active. */
const NAV: Record<string, Item[]> = {
  ADMIN: [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/admin/students', label: 'Students', icon: GraduationCap, children: [{ href: '/admin/students', label: 'Student Management' }, { href: '/admin/enrollment', label: 'Enrollment Recovery' }] },
    { href: '/admin/users', label: 'Staff & Setup', icon: UserCog, children: [{ href: '/admin/users', label: 'Teachers & Admins' }, { href: '/admin/departments', label: 'Academic Configuration' }, { href: '/admin/classrooms', label: 'Academic Groups' }] },
    { href: '/admin/live', label: 'Live Examinations', icon: Radar },
    { href: '/admin/reports', label: 'Reports', icon: FileText, children: [{ href: '/admin/reports', label: 'Download Reports' }, { href: '/admin/analytics', label: 'Analytics' }, { href: '/admin/leaderboard', label: 'Leaderboards' }] },
    { href: '/admin/audit', label: 'System', icon: Activity, children: [{ href: '/admin/audit', label: 'Audit Logs' }, { href: '/admin/settings', label: 'System Health' }] },
  ],
  TEACHER: [
    { href: '/teacher', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/teacher/classrooms', label: 'My Classes', icon: School, children: [{ href: '/teacher/classrooms', label: 'Saved Classes' }, { href: '/teacher/students', label: 'Students' }] },
    { href: '/teacher/assessments', label: 'Assessments', icon: ClipboardList, children: [{ href: '/teacher/assessments', label: 'My Assessments' }, { href: '/teacher/questions', label: 'Question Bank' }] },
    { href: '/teacher/live', label: 'Live Room', icon: Radar },
    { href: '/teacher/results', label: 'Results', icon: FileCheck2, children: [{ href: '/teacher/results', label: 'Results & Evaluation' }, { href: '/teacher/leaderboard', label: 'Leaderboard' }] },
    { href: '/teacher/reports', label: 'Reports', icon: FileText, children: [{ href: '/teacher/reports', label: 'Download Reports' }, { href: '/teacher/analytics', label: 'Analytics' }] },
    { href: '/teacher/settings', label: 'Settings', icon: Settings },
  ],
  STUDENT: [
    { href: '/student', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/student/join', label: 'Join Assessment', icon: KeyRound },
    { href: '/student/upcoming', label: 'My Assessments', icon: CalendarClock, children: [{ href: '/student/upcoming', label: 'Upcoming' }, { href: '/student/history', label: 'History' }] },
    { href: '/student/results', label: 'Results & Grades', icon: Award, children: [{ href: '/student/results', label: 'Published Results' }, { href: '/student/performance', label: 'Performance & Grades' }, { href: '/student/leaderboard', label: 'Leaderboard' }] },
    { href: '/student/reports', label: 'My Reports', icon: FileText },
    { href: '/student/profile', label: 'Profile', icon: User },
  ],
};

const SIDEBAR_KEY = 'aitr-sidebar';
/** Collapse / expand the sidebar from anywhere (e.g. the live room's "Expand live room" button). */
export const setSidebarCollapsed = (v: boolean) => window.dispatchEvent(new CustomEvent('aitr:sidebar', { detail: v }));

function crumbs(nav: Item[], path: string) {
  for (const n of nav) {
    const kids = n.children ?? [];
    const c = kids.find((k) => path === k.href || path.startsWith(k.href + '/'));
    if (c) return c.label === n.label ? [n.label] : [n.label, c.label];
    if (path === n.href || (n.href !== nav[0].href && path.startsWith(n.href + '/'))) return [n.label];
  }
  return path === '/change-password' ? ['Change password'] : [];
}

export function AppShell({ roles, children }: { roles: Me['role'][]; children: ReactNode }) {
  const { me, ready } = useRequireRole(roles);
  const { logout } = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(SIDEBAR_KEY) === '1'); } catch { /* storage unavailable */ }
    const on = (e: Event) => setCollapsed(!!(e as CustomEvent).detail);
    window.addEventListener('aitr:sidebar', on);
    return () => window.removeEventListener('aitr:sidebar', on);
  }, []);
  const toggle = () => setCollapsed((c) => { try { localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1'); } catch { /* ignore */ } return !c; });
  if (!ready || !me) return <div className="p-10"><LoadingBlock rows={6} /></div>;
  const nav = NAV[me.role === 'HEAD_ADMIN' ? 'ADMIN' : me.role];
  const active = (href: string) => (href === nav[0].href ? path === href : path === href || path.startsWith(href + '/'));
  const initials = me.name.replace(/^(Prof|Dr|Mr|Ms|Mrs)\.?\s+/i, '').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  const profileHref = me.role === 'STUDENT' ? '/student/profile' : me.role === 'TEACHER' ? '/teacher/settings' : '/admin/settings';
  const crumb = crumbs(nav, path);
  const mini = collapsed && !open; // icon-only rail on desktop
  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#121212]" style={{ ['--sb' as any]: mini ? '68px' : 'var(--sidebar-w)' }}>
      <aside className={cx('fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#E2E8F0] bg-white transition-[width,transform] duration-200 dark:bg-[#18181B]', open ? 'w-[var(--sidebar-w)] translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0', 'lg:w-[var(--sb)]')} aria-label="Sidebar">
        {/* brand block: AITR (primary) and Geeks of Gurukul logos, original colours */}
        <Link href={nav[0].href} aria-label="Dashboard" className={cx('block shrink-0 border-b border-[#EEF2F6] dark:border-[#28282C]', mini ? 'px-2 py-3' : 'px-3 pb-3 pt-4')}>
          {mini ? (
            <Logo which="aitr" height={11} className="mx-auto" />
          ) : (
            <>
              <span className="flex items-center justify-center gap-1.5">
                <Logo which="aitr" height={24} />
                <PartnerMark size={11} />
                <Logo which="gog" height={28} />
              </span>
              <span className="mt-2.5 flex items-center gap-2 whitespace-nowrap text-[11px] text-[#64748B]"><span className="h-px flex-1 bg-[#E2E8F0] dark:bg-[#2F2F34]" />Smart Assessment Portal<span className="h-px flex-1 bg-[#E2E8F0] dark:bg-[#2F2F34]" /></span>
            </>
          )}
        </Link>
        
        <nav className={cx('scroll-thin min-h-0 flex-1 space-y-1 overflow-y-auto pb-3 pt-4', mini ? 'px-2' : 'px-3')} aria-label="Main">
          {nav.map((n) => {
            const hrefs = n.children ? n.children.map((c) => c.href) : [n.href];
            const on = hrefs.some((h) => active(h));
            return (
              <div key={n.href}>
                <Link href={n.href} onClick={() => setOpen(false)} title={mini ? n.label : undefined} aria-current={on && !n.children ? 'page' : undefined} aria-expanded={n.children && !mini ? on : undefined}
                  className={cx('relative flex items-center gap-3 rounded-lg text-[13.5px] transition-colors', mini ? 'h-10 justify-center' : 'px-3 py-2.5', on ? 'bg-[#EAF1FD] font-semibold text-indigo dark:bg-white/[.06] dark:text-[#C4C2FF]' : 'font-medium text-[#334155] hover:bg-[#F5F7FA] hover:text-indigo dark:text-[#B4B4BB] dark:hover:bg-white/[.04]')}>
                  {on && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-indigo dark:bg-[#8C87FF]" aria-hidden />}
                  <n.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                  {!mini && <span className="min-w-0 flex-1 truncate">{n.label}</span>}
                  {!mini && n.children && <ChevronDown className={cx('h-3.5 w-3.5 opacity-50 transition', on ? 'rotate-0' : '-rotate-90')} />}
                </Link>
                {!mini && n.children && on && (
                  <div className="mb-1 ml-[21px] mt-0.5 space-y-0.5 border-l border-[#E2E8F0] pl-3 dark:border-[#2F2F34]">
                    {n.children.map((c) => {
                      const cOn = active(c.href);
                      return <Link key={c.href} href={c.href} onClick={() => setOpen(false)} aria-current={cOn ? 'page' : undefined} className={cx('block truncate rounded-md px-2.5 py-1.5 text-[13px]', cOn ? 'font-medium text-indigo dark:text-[#C4C2FF]' : 'text-[#64748B] hover:text-indigo')}>{c.label}</Link>;
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        {!mini && (
          <div className="pointer-events-none relative shrink-0 overflow-hidden" aria-hidden>
            {/* the whole AITR building, softly faded at the top */}
            <img src="/brand/campus-wide.jpg" alt="" className="block h-auto w-full opacity-80 dark:opacity-30" style={{ WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 45%)', maskImage: 'linear-gradient(to bottom, transparent 0%, #000 45%)' }} />
          </div>
        )}
        <button onClick={toggle} className="hidden h-9 shrink-0 items-center justify-center gap-2 border-t border-[#E2E8F0] text-[12px] text-[#64748B] hover:bg-[#F5F7FA] hover:text-indigo dark:border-[#2F2F34] dark:hover:bg-white/[.04] lg:flex" aria-label={mini ? 'Expand sidebar' : 'Collapse sidebar'} data-testid="sidebar-toggle">
          {mini ? <PanelLeftOpen className="h-4 w-4" /> : <><PanelLeftClose className="h-4 w-4" /> Collapse</>}
        </button>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-[#191D40]/30 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0 transition-[padding] duration-200 lg:pl-[var(--sb)]">
        <header className="sticky top-0 z-20 flex h-[60px] items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur dark:bg-[#18181B]/95 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button className="rounded-md p-1.5 text-[#475569] hover:bg-[#F5F7FA] lg:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-indigo-navy">{me.institution?.name ?? 'Acropolis Institute of Technology and Research'}</p>
              <p className="flex min-w-0 items-center gap-1 truncate text-[12px] text-ink-muted" aria-label="Breadcrumb">
                <span className="truncate">{crumb.length ? ROLE_LABEL[me.role] : 'AITR × Geeks of Gurukul'}</span>
                {crumb.map((c) => <span key={c} className="flex min-w-0 items-center gap-1"><ChevronRight className="h-3 w-3 shrink-0 opacity-60" /><span className="truncate">{c}</span></span>)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
                        <ThemeToggle />
            <NotificationBell />
            <div className="relative">
              <button onClick={() => setMenu(!menu)} aria-label="Account menu" aria-expanded={menu} className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-[#F5F7FA] dark:hover:bg-white/[.04]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#373486] text-[12px] font-semibold text-white">{initials}</span>
                <span className="hidden min-w-0 text-left md:block">
                  <span className="block max-w-[170px] truncate text-[13px] font-medium text-indigo-navy">{me.name}</span>
                  <span className="block max-w-[170px] truncate text-[11px] text-ink-muted">{me.designation || ROLE_LABEL[me.role]}{me.isDemo ? ' · Demo' : ''}</span>
                </span>
                <ChevronDown className="h-4 w-4 text-ink-muted" />
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                  <div className="modal-enter absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white py-1 shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
                    <div className="border-b border-[#E2E8F0] px-4 py-2.5">
                      <p className="truncate text-[13px] font-medium text-ink">{me.name}</p>
                      <p className="truncate text-[11px] text-ink-muted">{me.email ?? ROLE_LABEL[me.role]}</p>
                    </div>
                    <Link href={profileHref} onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2 text-[13px] text-ink hover:bg-[#F5F7FA]"><User className="h-4 w-4" /> {me.role === 'STUDENT' ? 'My profile' : 'Settings'}</Link>
                    <Link href="/change-password" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2 text-[13px] text-ink hover:bg-[#F5F7FA]"><KeyRound className="h-4 w-4" /> Change password</Link>
                    <button onClick={logout} className="flex w-full items-center gap-2 border-t border-[#E2E8F0] px-4 py-2 text-left text-[13px] text-[#E02424] hover:bg-red-50"><LogOut className="h-4 w-4" /> Sign out</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1480px] px-4 py-5 lg:px-6">{children}</main>
        <footer className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3 text-[11px] text-ink-muted lg:px-6">
          <BrandLogos size="sm" />
          <span>© {new Date().getFullYear()} AITR × Geeks of Gurukul · {PLATFORM}</span>
        </footer>
      </div>
    </div>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ items: any[]; unread: number }>({ items: [], unread: 0 });
  const load = () => api.get('/notifications?limit=15').then(setData).catch(() => null);
  useEffect(() => {
    load();
    const s = getSocket();
    const on = () => load();
    s.on('notification', on);
    return () => {
      s.off('notification', on);
    };
  }, []);
  return (
    <div className="relative">
      <button aria-label="Notifications" onClick={() => setOpen(!open)} className="relative rounded-lg p-2 text-[#475569] hover:bg-[#F5F7FA] dark:text-[#B4B4BB] dark:hover:bg-white/[.04]">
        <Bell className="h-5 w-5" />
        {data.unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E53935] px-1 text-[10px] font-semibold text-white">{data.unread > 99 ? '99+' : data.unread}</span>}
      </button>
      {open && (
        <div className="modal-enter absolute right-0 z-20 mt-2 w-[min(24rem,calc(100vw-1.5rem))] rounded-lg border border-[#E2E8F0] bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
          <div className="flex items-center justify-between border-b border-ink-line px-4 py-2.5">
            <span className="text-sm font-semibold">Notifications</span>
            <button className="text-xs text-indigo hover:underline" onClick={() => api.post('/notifications/read', {}).then(load)}>
              Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <p className="p-6 text-center text-xs text-ink-muted">No notifications</p>}
            {data.items.map((n) => (
              <Link key={n._id} href={n.link ?? '#'} onClick={() => { setOpen(false); api.post('/notifications/read', { ids: [n._id] }).then(load); }} className={cx('block border-b border-ink-line/60 px-4 py-2.5 text-sm last:border-0 hover:bg-ink-bg', !n.read && 'bg-indigo-soft/50')}>
                <p className="text-ink">{n.title}</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">{fmtDateTime(n.createdAt)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}