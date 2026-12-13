'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { Button, Input } from './ui';
import { api } from '@/lib/api';

/** Join with an examination code. With `auto`, a code that came from a QR / joining link is used straight away. */
export function JoinBox({ initial = '', auto = false }: { initial?: string; auto?: boolean }) {
  const [code, setCode] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const tried = useRef(false);
  const join = useCallback(async (c: string) => {
    setErr(''); setBusy(true);
    try { const r = await api.post('/exam/join', { code: c.trim() }); router.push(`/exam/${r.attemptId}`); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }, [router]);
  useEffect(() => { if (auto && initial.trim().length >= 4 && !tried.current) { tried.current = true; join(initial); } }, [auto, initial, join]);
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); join(code); }}>
      <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. AITR7284" className="h-12 text-center font-mono text-xl tracking-widest" maxLength={12} aria-label="Examination code" data-testid="join-code" autoComplete="off" />
      {err && <p role="alert" className="text-sm text-bad" data-testid="join-error">{err}</p>}
      <Button type="submit" className="w-full" loading={busy} disabled={code.trim().length < 4} data-testid="join-btn">Join <ArrowRight className="h-4 w-4" /></Button>
    </form>
  );
}
