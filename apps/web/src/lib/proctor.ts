'use client';
/**
 * Phase 2 — on-device camera & audio monitoring.
 * Uses MediaPipe Face Landmarker (WASM + model served locally from /mediapipe). Frames never leave the device;
 * only summarised events (direction, duration, confidence) are reported. Outputs are review flags, not verdicts.
 */
export interface ProctorConfig {
  head: boolean; gaze: boolean; faceMissing: boolean; multiFace: boolean;
  observeSec: number; flagSec: number; faceMissingSec: number; cooldownSec: number;
  yawDeg: number; pitchDeg: number; gazeRatio: number;
}
export const DEFAULT_PROCTOR: ProctorConfig = { head: true, gaze: true, faceMissing: true, multiFace: true, observeSec: 3, flagSec: 5, faceMissingSec: 5, cooldownSec: 8, yawDeg: 22, pitchDeg: 18, gazeRatio: 0.28 };

type Report = (e: { type: string; durationSec?: number; confidence?: number; meta?: any }) => void;

export class CameraProctor {
  private landmarker: any = null;
  private raf = 0;
  private video: HTMLVideoElement;
  private last = { head: 'straight', gaze: 'center', since: 0, face: true, faceSince: 0, multiSince: 0 };
  private lastReport: Record<string, number> = {};
  private calib = { yaw: 0, pitch: 0, n: 0 };
  status: 'OFF' | 'LOADING' | 'OK' | 'FACE_MISSING' | 'POOR_LIGHTING' | 'ERROR' = 'OFF';
  onStatus?: (s: string, head?: string, gaze?: string) => void;

  constructor(private stream: MediaStream, private report: Report, private cfg: ProctorConfig = DEFAULT_PROCTOR) {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = stream;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => this.report({ type: 'CAMERA', meta: { status: 'DISABLED' } }));
  }

  async start() {
    this.status = 'LOADING';
    await this.video.play().catch(() => null);
    try {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
      this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 3,
        outputFacialTransformationMatrixes: true,
      });
    } catch (e) {
      this.status = 'ERROR';
      this.onStatus?.('ERROR');
      throw new Error('Face detection model could not be loaded (see deployment guide: scripts/fetch-models.sh)');
    }
    this.status = 'OK';
    let lastT = 0;
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      if (t - lastT < 200) return; // ~5 fps is enough and keeps CPU low
      lastT = t;
      this.tick(performance.now());
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Brightness check for the lighting test during system verification. */
  brightness(): number {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 48;
    const g = c.getContext('2d')!;
    g.drawImage(this.video, 0, 0, 64, 48);
    const d = g.getImageData(0, 0, 64, 48).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return s / (d.length / 4);
  }

  /** One-shot face check for system verification. */
  async faceVisible(): Promise<boolean> {
    if (!this.landmarker) return false;
    const r = this.landmarker.detectForVideo(this.video, performance.now());
    return (r.faceLandmarks?.length ?? 0) > 0;
  }

  private emit(type: string, key: string, payload: any) {
    const now = Date.now();
    if (now - (this.lastReport[key] ?? 0) < this.cfg.cooldownSec * 1000) return; // debounce / cooldown
    this.lastReport[key] = now;
    this.report({ type, ...payload });
  }

  private tick(now: number) {
    if (!this.landmarker || this.video.readyState < 2) return;
    const r = this.landmarker.detectForVideo(this.video, now);
    const faces = r.faceLandmarks?.length ?? 0;
    const sec = (since: number) => (since ? (Date.now() - since) / 1000 : 0);

    // face missing
    if (faces === 0) {
      if (this.last.face) { this.last.face = false; this.last.faceSince = Date.now(); }
      if (this.cfg.faceMissing && sec(this.last.faceSince) >= this.cfg.faceMissingSec) {
        this.emit('FACE_MISSING', 'face', { durationSec: Math.round(sec(this.last.faceSince)), confidence: 0.9 });
      }
      this.status = this.brightness() < 35 ? 'POOR_LIGHTING' : 'FACE_MISSING';
      this.onStatus?.(this.status);
      return;
    }
    this.last.face = true;
    this.status = 'OK';

    // multiple faces (sustained ≥ 2 s to avoid flicker)
    if (faces > 1) {
      if (!this.last.multiSince) this.last.multiSince = Date.now();
      if (this.cfg.multiFace && sec(this.last.multiSince) >= 2) this.emit('MULTIPLE_FACES', 'multi', { confidence: 0.8, meta: { count: faces } });
    } else this.last.multiSince = 0;

    // head pose from the facial transformation matrix (approximate yaw/pitch in degrees)
    const m = r.facialTransformationMatrixes?.[0]?.data as number[] | undefined;
    let yaw = 0, pitch = 0;
    if (m) {
      yaw = (Math.atan2(-m[8], Math.sqrt(m[9] ** 2 + m[10] ** 2)) * 180) / Math.PI;
      pitch = (Math.atan2(m[9], m[10]) * 180) / Math.PI;
      if (this.calib.n < 15) { this.calib.yaw += yaw; this.calib.pitch += pitch; this.calib.n++; }
      const cy = this.calib.n ? this.calib.yaw / this.calib.n : 0, cp = this.calib.n ? this.calib.pitch / this.calib.n : 0;
      yaw -= cy; pitch -= cp;
    }
    const head = yaw > this.cfg.yawDeg ? 'left' : yaw < -this.cfg.yawDeg ? 'right' : pitch > this.cfg.pitchDeg ? 'down' : pitch < -this.cfg.pitchDeg ? 'up' : 'straight';

    // gaze from iris position relative to eye corners (landmarks 468/473 = iris centres)
    const lm = r.faceLandmarks[0];
    let gaze = 'center';
    if (lm?.length > 473) {
      const ratio = (iris: any, a: any, b: any) => (iris.x - a.x) / Math.max(1e-6, b.x - a.x) - 0.5;
      const g = (ratio(lm[468], lm[33], lm[133]) + ratio(lm[473], lm[362], lm[263])) / 2;
      gaze = g > this.cfg.gazeRatio ? 'left' : g < -this.cfg.gazeRatio ? 'right' : 'center';
    }
    const away = head !== 'straight' || gaze !== 'center';
    const dir = head !== 'straight' ? head : gaze;
    if (away) {
      if (!this.last.since) this.last.since = Date.now();
      const d = sec(this.last.since);
      if (d >= this.cfg.observeSec) {
        const flag = d >= this.cfg.flagSec;
        const type = head !== 'straight' ? 'HEAD_MOVEMENT' : 'GAZE';
        if ((type === 'HEAD_MOVEMENT' && this.cfg.head) || (type === 'GAZE' && this.cfg.gaze)) {
          this.emit(type, `${type}:${flag ? 'flag' : 'obs'}`, { durationSec: Math.round(d), confidence: 0.6, meta: { direction: dir, flag } });
        }
      }
    } else this.last.since = 0;
    this.onStatus?.('OK', head, gaze);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.landmarker?.close?.();
    this.stream.getTracks().forEach((t) => t.stop());
    this.status = 'OFF';
  }
}

/** Web Audio background-noise monitor — measures level only; nothing is recorded or transcribed. */
export class NoiseMonitor {
  private ctx?: AudioContext;
  private t?: any;
  private loudSince = 0;
  private lastReport = 0;
  constructor(private stream: MediaStream, private report: Report) {
    stream.getAudioTracks()[0]?.addEventListener('ended', () => report({ type: 'AUDIO', meta: { kind: 'microphone_disconnected', flag: true } }));
  }
  start() {
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const an = this.ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let baseline = 0, n = 0;
    this.t = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      const rms = Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length);
      const db = 20 * Math.log10(rms + 1e-8);
      if (n < 20) { baseline = (baseline * n + db) / (n + 1); n++; return; }
      const loud = db > baseline + 18;
      const now = Date.now();
      if (loud) {
        if (!this.loudSince) this.loudSince = now;
        const d = (now - this.loudSince) / 1000;
        if (now - this.lastReport > 15000 && (d >= 4 || db > baseline + 30)) {
          this.lastReport = now;
          this.report({ type: 'AUDIO', durationSec: Math.round(d), meta: { kind: d >= 4 ? 'sustained' : 'sudden', flag: d >= 8 } });
        }
      } else this.loudSince = 0;
    }, 250);
  }
  stop() {
    clearInterval(this.t);
    this.ctx?.close();
    this.stream.getTracks().forEach((t) => t.stop());
  }
}
