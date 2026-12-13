'use client';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { Video, VideoOff, Maximize2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Badge, Empty } from './ui';

/* ------------------------------------------------------------------ */
/* Teacher: view student camera / screen streams (WebRTC, P2P)         */
/* ------------------------------------------------------------------ */
export function LiveMediaGrid({ assessmentId, rows, kind, enabled, flaggedOnly, cameraAvail, onRequest }: { assessmentId: string; rows: any[]; kind: 'camera' | 'screen'; enabled?: boolean; flaggedOnly?: boolean; cameraAvail?: Set<string>; onRequest?: (attemptId: string) => void }) {
  const [state, setState] = useState<'idle' | 'connecting' | 'ready' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [pubs, setPubs] = useState<Set<string>>(new Set());
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [big, setBig] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const sock = useRef<Socket | null>(null);
  const pcs = useRef<Record<string, RTCPeerConnection>>({});
  const ice = useRef<RTCIceServer[]>([]);
  const PER = 12;

  useEffect(() => {
    if (!enabled) return;
    let closed = false;
    setState('connecting');
    api.post(`/live/assessments/${assessmentId}/media-token`).then(({ mediaUrl, token }) => {
      if (closed) return;
      const s = io(mediaUrl, { path: '/media.io', auth: { token }, transports: ['websocket'] });
      sock.current = s;
      s.on('connect', () => setState('ready'));
      s.on('connect_error', (e) => { setState('error'); setErr(`Camera/video server not reachable (${e.message}).`); });
      s.on('ice', (x) => (ice.current = x));
      s.on('publishers', (list: any[]) => setPubs(new Set(list.filter((p) => p.kind === kind).map((p) => p.attemptId))));
      s.on('publisher_up', (p) => p.kind === kind && setPubs((x) => new Set(x).add(p.attemptId)));
      s.on('publisher_down', (p) => { if (p.kind !== kind) return; setPubs((x) => { const n = new Set(x); n.delete(p.attemptId); return n; }); pcs.current[p.attemptId]?.close(); delete pcs.current[p.attemptId]; setStreams((x) => { const n = { ...x }; delete n[p.attemptId]; return n; }); });
      s.on('signal', async ({ from, attemptId, data }) => {
        let pc = pcs.current[attemptId];
        if (data.sdp?.type === 'offer') {
          pc?.close();
          pc = new RTCPeerConnection({ iceServers: ice.current });
          pcs.current[attemptId] = pc;
          pc.ontrack = (ev) => setStreams((x) => ({ ...x, [attemptId]: ev.streams[0] }));
          pc.onicecandidate = (ev) => ev.candidate && s.emit('signal', { to: from, data: { candidate: ev.candidate } });
          await pc.setRemoteDescription(data.sdp);
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          s.emit('signal', { to: from, data: { sdp: pc.localDescription } });
        } else if (data.candidate && pc) await pc.addIceCandidate(data.candidate).catch(() => null);
      });
    }).catch((e) => { setState('error'); setErr(e.message); });
    return () => { closed = true; sock.current?.close(); Object.values(pcs.current).forEach((p) => p.close()); pcs.current = {}; };
  }, [assessmentId, enabled, kind]);

  // Subscribe only to visible feeds (bandwidth): current page of publishers
  const visible = rows.filter((r) => pubs.has(r.attemptId)).slice(page * PER, page * PER + PER);
  useEffect(() => {
    visible.forEach((r) => { if (!pcs.current[r.attemptId]) sock.current?.emit('want', { attemptId: r.attemptId, kind }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.map((v) => v.attemptId).join(','), kind]);

  if (!enabled) return <Empty icon={<VideoOff className="h-5 w-5" />} title={kind === 'camera' ? 'Live webcam view is off for this examination' : 'Live screen sharing is off for this examination'} text="Enable it in the assessment's Security & Proctoring settings (Phase 2). Camera-based detection can still run without live video." />;
  if (state === 'error') return <Empty icon={<VideoOff className="h-5 w-5" />} title="Live video unavailable" text={err} />;
  const offStream = rows.filter((r) => ['IN_PROGRESS', 'SECURITY_LOCKED', 'TEACHER_LOCKED'].includes(r.status) && !pubs.has(r.attemptId));
  return (
    <div className="p-4">
      <p className="mb-3 text-xs text-ink-muted">{state === 'ready' ? `${pubs.size} ${kind === 'camera' ? 'cameras' : 'screens'} available` : 'Connecting to the camera/video server…'}{flaggedOnly && ' · Cameras open automatically only for flagged students (saves bandwidth).'}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {visible.map((r) => (
          <div key={r.attemptId} className="overflow-hidden rounded-lg border border-ink-line bg-indigo-navy">
            <VideoTile stream={streams[r.attemptId]} />
            <div className="flex items-center justify-between bg-white px-2 py-1.5 text-xs">
              <span className="truncate"><b>{r.rollNumber}</b> {r.name}</span>
              <span className="flex items-center gap-1">{(r.counters?.flags ?? 0) > 0 && <Badge tone="red">{r.counters.flags}</Badge>}<button aria-label="Enlarge" onClick={() => setBig(r.attemptId)}><Maximize2 className="h-3.5 w-3.5" /></button></span>
            </div>
          </div>
        ))}
      </div>
      {pubs.size > PER && <div className="mt-3 flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page + 1) * PER >= pubs.size} onClick={() => setPage(page + 1)}>Next</Button></div>}
      {kind === 'camera' && onRequest && offStream.length > 0 && (
        <div className="mt-4"><p className="mb-2 text-xs font-medium text-ink-muted">Not streaming — request camera:</p><div className="flex flex-wrap gap-2">{offStream.map((r) => <Button key={r.attemptId} size="sm" variant="outline" onClick={() => onRequest(r.attemptId)}><Video className="h-3.5 w-3.5" /> {r.rollNumber}{cameraAvail?.has(r.attemptId) ? ' (flagged)' : ''}</Button>)}</div></div>
      )}
      {big && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6" onClick={() => setBig(null)}>
          <div className="w-full max-w-4xl"><VideoTile stream={streams[big]} large /><p className="mt-2 text-center text-sm text-white">{rows.find((r) => r.attemptId === big)?.name}</p></div>
          <button className="absolute right-6 top-6 text-white" aria-label="Close"><X className="h-6 w-6" /></button>
        </div>
      )}
    </div>
  );
}

function VideoTile({ stream, large }: { stream?: MediaStream; large?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current && stream) ref.current.srcObject = stream; }, [stream]);
  return stream ? <video ref={ref} autoPlay playsInline muted className={large ? 'w-full rounded-lg' : 'aspect-video w-full object-cover'} /> : <div className="flex aspect-video items-center justify-center text-xs text-indigo-100">Connecting…</div>;
}

/* ------------------------------------------------------------------ */
/* Student: publish camera / screen on request                         */
/* ------------------------------------------------------------------ */
export class MediaPublisher {
  private s: Socket | null = null;
  private pcs: Record<string, RTCPeerConnection> = {};
  private ice: RTCIceServer[] = [];
  private streams: Partial<Record<'camera' | 'screen', MediaStream>> = {};
  constructor(private attemptId: string) {}
  async connect() {
    if (this.s) return;
    const { mediaUrl, token } = await api.post(`/exam/attempts/${this.attemptId}/media-token`);
    const s = io(mediaUrl, { path: '/media.io', auth: { token }, transports: ['websocket'] });
    this.s = s;
    s.on('ice', (x) => (this.ice = x));
    s.on('want', async ({ viewer, kind }) => {
      const stream = this.streams[kind as 'camera' | 'screen'];
      if (!stream) return;
      const key = `${viewer}:${kind}`;
      this.pcs[key]?.close();
      const pc = new RTCPeerConnection({ iceServers: this.ice });
      this.pcs[key] = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (ev) => ev.candidate && s.emit('signal', { to: viewer, data: { candidate: ev.candidate } });
      const off = await pc.createOffer();
      await pc.setLocalDescription(off);
      s.emit('signal', { to: viewer, data: { sdp: pc.localDescription } });
    });
    s.on('signal', async ({ from, data }) => {
      const pc = Object.entries(this.pcs).find(([k]) => k.startsWith(from + ':'))?.[1];
      if (!pc) return;
      if (data.sdp) await pc.setRemoteDescription(data.sdp);
      else if (data.candidate) await pc.addIceCandidate(data.candidate).catch(() => null);
    });
    await new Promise<void>((res, rej) => { s.on('connect', () => res()); s.on('connect_error', rej); });
  }
  async publish(kind: 'camera' | 'screen', stream: MediaStream) {
    await this.connect();
    this.streams[kind] = stream;
    this.s!.emit('publish', { kind });
  }
  stop() {
    Object.values(this.pcs).forEach((p) => p.close());
    this.s?.emit('unpublish', { kind: 'camera' });
    this.s?.emit('unpublish', { kind: 'screen' });
    this.s?.close();
    this.s = null;
  }
}
