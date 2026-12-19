import { NativeModule, registerWebModule } from 'expo';

import type {
  OverlayLayer,
  SuperliveEngineApi,
  SuperliveEngineEvents,
  StreamStatusEvent,
  VideoConfig,
} from './SuperliveEngine.types';
import { mockState } from './web/mockState';

/** How long the fake RTMP handshake takes before the stream reports `live`. */
const CONNECT_DELAY_MS = 900;

/**
 * Web mock engine. `<EnginePreview />` shows the webcam (or a test card) with the overlay layers
 * composited on a canvas, exactly as the native encoders will. Streaming is simulated: status and
 * stats events fire as they would natively, but nothing leaves the browser.
 */
class SuperliveEngineModule
  extends NativeModule<SuperliveEngineEvents>
  implements SuperliveEngineApi
{
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  hello(): string {
    return 'hello from web';
  }

  async ping(): Promise<string> {
    this.emit('onStreamStatus', { status: 'idle', message: 'pong from web' });
    return 'pong';
  }

  async startPreview(config: VideoConfig): Promise<void> {
    mockState.log(
      `startPreview ${config.width}x${config.height}@${config.fps} ${config.source} ${config.orientation}`,
    );
    mockState.set({ config, previewing: true, bitrateKbps: config.bitrateKbps });
  }

  async stopPreview(): Promise<void> {
    mockState.log('stopPreview');
    mockState.set({ previewing: false });
  }

  async startStream(rtmpUrl: string, streamKey: string): Promise<void> {
    const s = mockState.get();
    if (s.status === 'connecting' || s.status === 'live') {
      throw new Error('Already streaming');
    }
    if (!/^rtmps?:\/\/[^/\s]+/i.test(rtmpUrl)) {
      this.setStatus({ status: 'failed', message: `Invalid RTMP URL: ${rtmpUrl}` });
      throw new Error(`Invalid RTMP URL: ${rtmpUrl}`);
    }
    if (!streamKey) {
      this.setStatus({ status: 'failed', message: 'Missing stream key' });
      throw new Error('Missing stream key');
    }
    mockState.log(`startStream ${rtmpUrl} key=${'•'.repeat(Math.min(streamKey.length, 8))}`);
    mockState.set({ streamUrl: rtmpUrl });
    this.setStatus({ status: 'connecting', message: rtmpUrl });

    this.connectTimer = setTimeout(() => {
      mockState.set({ streamStartedAt: Date.now() });
      this.setStatus({ status: 'live', message: 'mock stream (nothing is sent)' });
      this.statsTimer = setInterval(() => this.emitStats(), 1000);
    }, CONNECT_DELAY_MS);
  }

  async stopStream(): Promise<void> {
    mockState.log('stopStream');
    this.clearTimers();
    mockState.set({ streamStartedAt: null, streamUrl: null });
    this.setStatus({ status: 'stopped' });
  }

  async switchCamera(): Promise<void> {
    const facing = mockState.get().facing === 'back' ? 'front' : 'back';
    mockState.log(`switchCamera → ${facing}`);
    mockState.set({ facing });
  }

  setMicMuted(muted: boolean): void {
    mockState.log(`setMicMuted ${muted}`);
    mockState.set({ muted });
  }

  setZoom(level: number): void {
    const zoom = Math.min(Math.max(level, 1), 8);
    mockState.log(`setZoom ${zoom.toFixed(1)}`);
    mockState.set({ zoom });
  }

  setBitrate(kbps: number): void {
    mockState.log(`setBitrate ${kbps}`);
    mockState.set({ bitrateKbps: kbps });
  }

  setOverlayLayers(layers: OverlayLayer[]): void {
    const shown = layers.filter((l) => l.visible).map((l) => l.id);
    mockState.log(`setOverlayLayers [${shown.join(', ')}]`);
    mockState.set({ layers });
  }

  updateOverlayImage(id: string, uri: string): void {
    // Called every second while the clock runs, so it is not logged (it would flood the log).
    const layers = mockState.get().layers.map((l) => (l.id === id ? { ...l, uri } : l));
    mockState.set({ layers });
  }

  private setStatus(event: StreamStatusEvent): void {
    mockState.set({ status: event.status });
    this.emit('onStreamStatus', event);
  }

  private emitStats(): void {
    const s = mockState.get();
    const fps = s.config?.fps ?? 30;
    const jitter = 0.92 + Math.random() * 0.1;
    this.emit('onStreamStats', {
      bitrateKbps: Math.round(s.bitrateKbps * jitter),
      fps: fps - (Math.random() < 0.1 ? 1 : 0),
      droppedFrames: 0,
      durationSec: s.streamStartedAt ? Math.floor((Date.now() - s.streamStartedAt) / 1000) : 0,
    });
  }

  private clearTimers(): void {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.connectTimer = null;
    this.statsTimer = null;
  }
}

export default registerWebModule(SuperliveEngineModule, 'SuperliveEngine');
