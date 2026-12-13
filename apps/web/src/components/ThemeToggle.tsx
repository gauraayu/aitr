'use client';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

import { THEME_KEY as KEY } from '@/lib/theme';

export function setTheme(t: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', t === 'dark');
  try { localStorage.setItem(KEY, t); } catch { /* storage may be blocked */ }
  window.dispatchEvent(new CustomEvent('aitr-theme', { detail: t }));
}
export function useTheme() {
  const [t, setT] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    setT(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    const on = (e: Event) => setT((e as CustomEvent).detail);
    window.addEventListener('aitr-theme', on);
    return () => window.removeEventListener('aitr-theme', on);
  }, []);
  return t;
}

/** Sun / moon switch between light and dark themes. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const t = useTheme();
  const next = t === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" onClick={() => setTheme(next)} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} data-testid="theme-toggle"
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-ink-line bg-white text-indigo-navy transition hover:border-indigo/40 ${className}`}>
      {t === 'dark' ? <Sun className="h-[18px] w-[18px] text-amber-400" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}
