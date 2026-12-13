'use client';
import clsx from 'clsx';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { X, Loader2, Inbox, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export const cx = clsx;

/* ---------------- Button ---------------- */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'outline';
export function Button({ variant = 'primary', size = 'md', loading, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' && 'h-8 px-3 text-xs',
        size === 'md' && 'h-9 px-3.5 text-[13px]',
        size === 'lg' && 'h-11 px-5 text-sm',
        variant === 'primary' && 'bg-indigo text-white shadow-sm hover:bg-indigo-deep',
        variant === 'secondary' && 'border border-indigo/15 bg-indigo-soft text-indigo hover:bg-indigo-100',
        variant === 'outline' && 'border border-[#E2E8F0] bg-white text-ink hover:border-indigo/30 hover:bg-[#F8FAFC]',
        variant === 'ghost' && 'text-ink-muted hover:bg-ink-bg hover:text-ink',
        variant === 'danger' && 'bg-bad text-white hover:bg-red-700',
        variant === 'success' && 'bg-gog text-white hover:brightness-95',
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

/* ---------------- Form fields ---------------- */
export function Field({ label, hint, error, children, className, required }: { label?: string; hint?: string; error?: string; children: ReactNode; className?: string; required?: boolean }) {
  return (
    <label className={cx('block', className)}>
      {label && (
        <span className="mb-1 block text-xs font-medium text-ink">
          {label} {required && <span className="text-bad">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-ink-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] text-bad">{error}</span>}
    </label>
  );
}
const inputCls = 'w-full min-w-0 rounded-lg border border-[#E2E8F0] bg-white px-3 text-[13px] text-ink placeholder:text-ink-muted/70 focus:border-indigo focus:outline-none focus:ring-2 focus:ring-indigo/15 disabled:bg-ink-bg';
/** A width given by the caller (w-40, w-72 …) replaces the default full width; on small screens fields still shrink. */
const sized = (className?: string) => (/(^|\s)(sm:|md:|lg:)?w-/.test(className ?? '') ? inputCls.replace('w-full ', 'max-w-full ') : inputCls);
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(sized(className), 'h-9', className)} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(inputCls, 'py-2 min-h-[80px]', className)} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cx(sized(className), 'h-9 pr-8', className)}>
    {children}
  </select>
);
export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className={cx('flex items-start justify-between gap-4 py-2', disabled && 'opacity-50')}>
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="block text-xs text-ink-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-gog' : 'bg-gray-300')}
      >
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  );
}

/* ---------------- Layout primitives ---------------- */
export const Card = ({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) => (
  <div {...p} className={cx('min-w-0 rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]', className)}>
    {children}
  </div>
);
export function CardHeader({ title, subtitle, actions, icon }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-2 pt-4">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="text-indigo">{icon}</span>}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-indigo-navy">{title}</h3>
          {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
const today = () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** Page title in the AITR style: date line, red accent bar, indigo title.
 *  `hero` = welcome banner (overview pages): soft AITR tint, campus photo on the right, optional fact strip below. */
export function PageHeader({ title, subtitle, actions, hero, facts }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; hero?: boolean; facts?: { label: string; value: ReactNode }[] }) {
  const head = (
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-[12px] text-ink-muted">
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-[#E53935]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
        {today()}
      </p>
      <div className="mt-1.5 flex items-stretch gap-3">
        <span className="w-1 shrink-0 rounded-full bg-indigo" aria-hidden />
        <div className="min-w-0">
          <h1 className={cx('font-bold tracking-tight text-indigo-navy', hero ? 'text-[22px] leading-7' : 'text-[22px] leading-7')}>{title}</h1>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-muted">{subtitle}</p>}
        </div>
      </div>
    </div>
  );
  if (hero)
    return (
      <div className="mb-4 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]" data-testid="welcome-banner">
        <div className="relative flex h-[104px] items-stretch bg-gradient-to-r from-[#F3F4FC] via-[#F6F8FC] to-[#EAF3FB] dark:from-[#232326] dark:via-[#1E1E21] dark:to-[#1E1E21]">
          <div className="relative z-10 flex min-w-0 flex-1 items-center justify-between gap-3 px-6 md:pr-[44%]">
            <div className="flex min-w-0 items-stretch gap-3">
              <span className="w-1 shrink-0 rounded-full bg-indigo" aria-hidden />
              <div className="min-w-0">
                <h1 className="truncate text-[22px] font-bold leading-8 tracking-tight text-indigo-navy">{title}</h1>
                {subtitle && <p className="mt-0.5 truncate text-[13.5px] text-[#475569]">{subtitle}</p>}
              </div>
            </div>
            {actions && <div className="hidden shrink-0 gap-2 lg:flex">{actions}</div>}
          </div>
          {/* AITR campus: large, on the right half, blending into the banner */}
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[44%] max-w-[600px] md:block" aria-hidden>
            <img src="/brand/campus-wide.jpg" alt="" className="h-full w-full object-cover object-[center_14%]" style={{ WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,.55) 22%, #000 48%)', maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,.55) 22%, #000 48%)' }} />
          </div>
        </div>
        {facts && facts.length > 0 && (
          <div className={cx('grid divide-[#E2E8F0] border-t border-[#E2E8F0] dark:divide-[#2F2F34]', facts.length >= 4 ? 'grid-cols-2 lg:grid-cols-4 lg:divide-x' : 'grid-cols-3 divide-x')}>
            {facts.map((f) => (
              <div key={f.label} className="min-w-0 px-6 py-2.5">
                <p className="text-[12px] text-ink-muted">{f.label}</p>
                <p className="mt-0.5 truncate text-[14px] font-semibold text-indigo-navy">{f.value ?? '—'}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      {head}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
/** Compact KPI card: soft tint, coloured line icon, number and label (AITR dashboard style). */
export function Stat({ label, value, icon, tone, hint, href }: { label: string; value: ReactNode; icon?: ReactNode; tone?: 'indigo' | 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple' | 'cyan'; hint?: ReactNode; href?: string }) {
  const tones: Record<string, string> = {
    indigo: 'bg-[#F3F3FC] border-[#E2E2F4] text-indigo',
    blue: 'bg-[#F0F6FD] border-[#DCE8F6] text-[#2563EB]',
    cyan: 'bg-[#EEF9FA] border-[#D6EEF1] text-[#0E7490]',
    green: 'bg-[#F0F8F2] border-[#D9EDDD] text-gog',
    amber: 'bg-[#FFF7EC] border-[#F6E4C6] text-[#D97706]',
    red: 'bg-[#FDF2F3] border-[#F5DCDF] text-[#E02424]',
    purple: 'bg-[#F6F2FD] border-[#E6DDF7] text-purple-700',
    gray: 'bg-[#F6F8FA] border-[#E2E8F0] text-[#475569]',
  };
  const auto = ['indigo', 'blue', 'cyan', 'green'][[...label].reduce((a, c) => a + c.charCodeAt(0), 0) % 4];
  const body = (
    <div className={cx('flex h-full min-w-0 items-center gap-4 rounded-xl border px-5 py-4 transition dark:border-[#2F2F34] dark:bg-[#1F1F22]', tones[tone ?? auto], href && 'hover:shadow-[0_4px_14px_rgba(15,23,42,0.07)]')}>
      {icon && <span className="shrink-0 text-current [&_svg]:h-7 [&_svg]:w-7 [&_svg]:stroke-[1.6]">{icon}</span>}
      <div className="min-w-0">
        <p className="text-[24px] font-bold leading-7 text-indigo-navy" data-testid={`stat-${label}`}>{value ?? '—'}</p>
        <p className="truncate text-[13px] text-[#475569]" title={label}>{label}</p>
        {hint && <p className="truncate text-[11.5px] text-ink-muted">{hint}</p>}
      </div>
    </div>
  );
  return href ? <a href={href} className="block min-w-0">{body}</a> : body;
}
export function Badge({ children, tone = 'gray', className }: { children: ReactNode; tone?: 'gray' | 'indigo' | 'green' | 'amber' | 'red' | 'blue' | 'purple'; className?: string }) {
  const t: Record<string, string> = { gray: 'bg-gray-100 text-gray-700', indigo: 'bg-indigo-soft text-indigo', green: 'bg-gog-soft text-green-800', amber: 'bg-amber-50 text-amber-800', red: 'bg-red-50 text-red-700', blue: 'bg-blue-50 text-blue-700', purple: 'bg-purple-50 text-purple-700' };
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 ring-1 ring-inset ring-black/[.04] py-0.5 text-[11px] font-medium', t[tone], className)}>{children}</span>;
}
export const statusTone = (s?: string): any =>
  ({ IN_PROGRESS: 'green', LIVE: 'green', READY: 'blue', WAITING: 'gray', SECURITY_LOCKED: 'red', TEACHER_LOCKED: 'amber', SUBMITTED: 'blue', AUTO_SUBMITTED: 'purple', REMOVED: 'gray', DRAFT: 'gray', SCHEDULED: 'amber', PUBLISHED: 'indigo', PAUSED: 'amber', ENDED: 'gray', CANCELLED: 'red' })[s ?? ''] ?? 'gray';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-[#EDF1F5] dark:bg-white/5', className)} />;
}
export function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-5 w-full" />
      ))}
    </div>
  );
}
export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 rounded-full bg-indigo-soft p-3 text-indigo">{icon ?? <Inbox className="h-5 w-5" />}</span>
      <p className="text-[13px] font-medium text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-xs text-ink-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{(error as any)?.message ?? 'Something went wrong'}</div>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

/* ---------------- Table ---------------- */
export interface Col<T> { key: string; label: ReactNode; render?: (row: T) => ReactNode; className?: string; align?: 'left' | 'right' | 'center' }
export function Table<T extends Record<string, any>>({ cols, rows, empty, onRowClick, rowKey, compact, testId }: { cols: Col<T>[]; rows: T[]; empty?: ReactNode; onRowClick?: (r: T) => void; rowKey?: (r: T, i: number) => string; compact?: boolean; testId?: string }) {
  if (!rows.length) return <>{empty ?? <Empty title="No records" />}</>;
  return (
    <div className="min-w-0 overflow-x-auto" data-testid={testId}>
      <table className="w-full text-left text-[13px]">
        <thead className="sticky top-0 z-[1] bg-[#F8FAFC] dark:bg-[#202024]">
          <tr>
            {cols.map((c) => (
              <th key={c.key} className={cx('border-y border-[#E2E8F0] px-4 py-2 text-[12px] font-medium text-[#64748B]', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center', c.className)}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r, i) : r._id ?? r.id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('border-b border-[#EEF2F6] transition-colors last:border-0 hover:bg-[#F8FAFC] dark:border-[#28282C] dark:hover:bg-white/[.02]', onRowClick && 'cursor-pointer')}>
              {cols.map((c) => (
                <td key={c.key} className={cx('break-words px-4 align-middle text-ink [overflow-wrap:anywhere]', compact ? 'py-1.5' : 'py-2.5', c.align === 'right' && 'text-right tabular-nums', c.align === 'center' && 'text-center', c.className)}>
                  {c.render ? c.render(r) : (r[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pager({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="flex items-center justify-between border-t border-ink-line px-4 py-2.5 text-xs text-ink-muted">
      <span>
        {total} records · page {page} of {pages}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

/* ---------------- Modal & confirm ---------------- */
export function Modal({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#191D40]/40 p-3 pt-[5vh] backdrop-blur-[2px] sm:p-4 sm:pt-[6vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className={cx('modal-enter flex max-h-[90vh] w-full min-w-0 flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-[0_20px_50px_rgba(15,23,42,0.18)]', size === 'sm' && 'max-w-md', size === 'md' && 'max-w-xl', size === 'lg' && 'max-w-3xl', size === 'xl' && 'max-w-5xl')}>
        <div className="flex items-center justify-between border-b border-ink-line px-5 py-3.5">
          <h2 className="text-base font-semibold text-indigo-navy">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded p-1 text-ink-muted hover:bg-ink-bg">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

type ConfirmOpts = { title: string; message?: ReactNode; confirmText?: string; danger?: boolean; reason?: boolean | string };
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<false | { reason: string }>>(async () => false);
const ToastCtx = createContext<(msg: string, tone?: 'success' | 'error' | 'info') => void>(() => {});

export function Providers({ children }: { children: ReactNode }) {
  const [c, setC] = useState<(ConfirmOpts & { resolve: (v: any) => void }) | null>(null);
  const [reason, setReason] = useState('');
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: string }[]>([]);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<false | { reason: string }>((resolve) => { setReason(''); setC({ ...o, resolve }); }), []);
  const toast = useCallback((msg: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const close = (v: any) => {
    c?.resolve(v);
    setC(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      <ToastCtx.Provider value={toast}>
        {children}
        <Modal
          open={!!c}
          onClose={() => close(false)}
          title={c?.title}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button variant={c?.danger ? 'danger' : 'primary'} disabled={!!c?.reason && reason.trim().length < 3} onClick={() => close({ reason: reason.trim() })} data-testid="confirm-ok">
                {c?.confirmText ?? 'Confirm'}
              </Button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-ink">
            {c?.message}
            {c?.reason && (
              <Field label={typeof c.reason === 'string' ? c.reason : 'Reason (recorded in audit log)'} required>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoFocus data-testid="confirm-reason" />
              </Field>
            )}
          </div>
        </Modal>
        <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={cx('pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm shadow-lg', t.tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : t.tone === 'info' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-green-200 bg-gog-soft text-green-900')}>
              {t.tone === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4" /> : t.tone === 'info' ? <Info className="mt-0.5 h-4 w-4" /> : <CheckCircle2 className="mt-0.5 h-4 w-4" />}
              <span>{t.msg}</span>
            </div>
          ))}
        </div>
      </ToastCtx.Provider>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);
export const useToast = () => useContext(ToastCtx);

export function Tabs({ tabs, value, onChange }: { tabs: { value: string; label: ReactNode }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-ink-line" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)} className={cx('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition', value === t.value ? 'border-indigo text-indigo' : 'border-transparent text-ink-muted hover:text-ink')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
