/**
 * Microphone level for the live screen's mic button (web mock): a Web Audio analyser on the
 * browser microphone, sampled 10 times a second. A test can force a level with `force`.
 */
export class WebAudioMeter {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Float32Array<ArrayBuffer> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = -1;
  forced: number | null = null;

  constructor(
    private readonly onLevel: (level: number) => void,
    private readonly isMuted: () => boolean,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 100);
    navigator.mediaDevices
      ?.getUserMedia({ audio: true, video: false })
      .then((stream) => {
        if (!this.timer) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        this.stream = stream;
        this.ctx = new AudioContext();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.data = new Float32Array(this.analyser.fftSize);
        this.ctx.createMediaStreamSource(stream).connect(this.analyser);
      })
      .catch(() => undefined); // no microphone or no permission: the level stays 0
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.send(0);
  }

  private tick(): void {
    if (this.forced !== null) return this.send(this.isMuted() ? 0 : this.forced);
    if (!this.analyser || !this.data || this.isMuted()) return this.send(0);
    this.analyser.getFloatTimeDomainData(this.data);
    let sum = 0;
    for (const s of this.data) sum += s * s;
    this.send(levelFromRms(Math.sqrt(sum / this.data.length)));
  }

  private send(level: number): void {
    if (Math.abs(level - this.last) < 0.02 && !(level === 0 && this.last !== 0)) return;
    this.last = level;
    this.onLevel(level);
  }
}

/** -50 dB (a quiet room) … 0 dB (very loud) → 0…1; the Swift AudioMeter uses the same scale. */
export function levelFromRms(rms: number): number {
  if (rms <= 0) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(1, (db + 50) / 50));
}
