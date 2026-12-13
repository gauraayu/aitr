'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from './ThemeToggle';

/**
 * Personal, semi-transparent diagonal watermark over the whole exam page (questions and code editor included).
 * It carries the student's name, roll number, enrollment number, date-time and the AITR logo, so a photo or
 * screenshot shows who took it. It never blocks typing (pointer-events: none). If it is removed or hidden in the
 * browser, it is re-created at once and the attempt is reported to the teacher.
 * It cannot stop phone photos or cropping — it only makes leaked questions traceable.
 */
export function ExamWatermark({ name, roll, enrollment, onTamper }: { name: string; roll?: string; enrollment?: string; onTamper?: (how: string) => void }) {
  const [logo, setLogo] = useState<string>('');
  const [stamp, setStamp] = useState(() => new Date());
  const theme = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const lastReport = useRef(0);
  const onTamperRef = useRef(onTamper);
  onTamperRef.current = onTamper;

  // embed the original AITR logo as a data URL so it can sit inside the SVG tile
  useEffect(() => {
    let alive = true;
    fetch('/brand/aitr-logo.png')
      .then((r) => r.blob())
      .then((b) => new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(b); }))
      .then((d) => alive && setLogo(d))
      .catch(() => null);
    const t = setInterval(() => setStamp(new Date()), 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const tile = useMemo(() => {
    const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]!);
    const when = stamp.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const l1 = esc(name);
    const l2 = esc([roll && `Roll ${roll}`, enrollment && `Enr ${enrollment}`].filter(Boolean).join(' · '));
    const l3 = esc(when);
    const img = logo ? `<image href="${logo}" x="0" y="-62" width="96" height="30" preserveAspectRatio="xMinYMid meet"/>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="250"><g transform="translate(40 190) rotate(-28)" font-family="Inter, Arial, sans-serif" fill="${theme === 'dark' ? '#E2E6F0' : '#191D40'}">${img}<text y="-14" font-size="17" font-weight="700">${l1}</text><text y="8" font-size="13" font-weight="600">${l2}</text><text y="28" font-size="12">${l3}</text></g></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }, [name, roll, enrollment, stamp, logo, theme]);

  // The overlay is managed directly in the DOM (outside React) so that, if someone deletes or hides it
  // in the browser, a fresh copy is put back immediately and the attempt is reported.
  useEffect(() => {
    const apply = (el: HTMLDivElement) => {
      el.setAttribute('data-testid', 'exam-watermark');
      el.setAttribute('aria-hidden', 'true');
      el.dataset.name = name;
      el.dataset.roll = roll ?? '';
      el.dataset.enrollment = enrollment ?? '';
      el.setAttribute('style', `position:fixed;inset:0;z-index:45;pointer-events:none;user-select:none;background-image:${tile};background-repeat:repeat;opacity:0.11;display:block;visibility:visible`);
    };
    const create = () => { const el = document.createElement('div'); apply(el); document.body.appendChild(el); ref.current = el; };
    if (!ref.current || !ref.current.isConnected) create(); else apply(ref.current);
    const tamper = (how: string) => {
      if (Date.now() - lastReport.current > 10_000) { lastReport.current = Date.now(); onTamperRef.current?.(how); }
    };
    let busy = false;
    const check = () => {
      if (busy) return;
      busy = true;
      try {
        const el = ref.current;
        if (!el || !el.isConnected) { create(); tamper('removed'); return; }
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05 || cs.backgroundImage === 'none' || el.dataset.name !== name) { apply(el); tamper('hidden'); }
      } finally { busy = false; }
    };
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: false });
    if (ref.current) mo.observe(ref.current, { attributes: true });
    const t = setInterval(check, 1500);
    return () => { mo.disconnect(); clearInterval(t); };
  }, [tile, name, roll, enrollment]);

  useEffect(() => () => { ref.current?.remove(); }, []);
  return null;
}
