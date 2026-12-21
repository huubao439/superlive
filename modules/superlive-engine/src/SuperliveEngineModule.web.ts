import { NativeModule, registerWebModule } from 'expo';

import {
  adaptiveStep,
  initialAdaptiveState,
  RECONNECT_WINDOW_MS,
  reconnectDelayMs,
  type AdaptiveState,
} from './policy';
import type {
  BoardState,
  DeviceStatusEvent,
  OverlayLayer,
  PermissionResult,
  SuperliveEngineApi,
  SuperliveEngineEvents,
  StreamStatusEvent,
  ThermalState,
  VideoConfig,
} from './SuperliveEngine.types';
import { mockState, type MockNetwork } from './web/mockState';
import { WebAudioMeter } from './web/audioMeter';
import { getBoard, keepBoards, renderBoardDataUri, syncBoard } from './web/otsvBoard';

/** How long the fake RTMP handshake takes before the stream reports `live`. */
const CONNECT_DELAY_MS = 900;

type BatteryManagerLike = EventTarget & { level: number; charging: boolean };

/**
 * Web mock engine. `<EnginePreview />` shows the webcam (or a test card) with the overlay layers
 * composited on a canvas, exactly as the native encoders will. Streaming is simulated: status and
 * stats events fire as they would natively, but nothing leaves the browser.
 *
 * Reliability can be exercised from the browser console (or an automated test):
 *   __superliveMock.setNetwork('down' | 'congested' | 'ok')
 *   __superliveMock.setThermal('nominal' | 'fair' | 'serious' | 'critical')
 *   __superliveMock.setBattery(0.15, false)
 *   __superliveMock.freezePreview()   (the camera "stops": the watchdog's failed state)
 *   __superliveMock.hangPreview(true) (the next startPreview never resolves)
 *   __superliveMock.setAudioLevel(0.7) (pretend the mic hears this; null = the real microphone)
 * The browser's own offline/online events also drop and restore the mock connection, and hiding
 * the tab while live shows the "Be right back" card (as backgrounding the app does on iOS).
 */
class SuperliveEngineModule
  extends NativeModule<SuperliveEngineEvents>
  implements SuperliveEngineApi
{
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnect: { startedAt: number; attempt: number } | null = null;
  private adaptive: AdaptiveState = initialAdaptiveState(2500);
  private batteryOverride = false;
  private hooksInstalled = false;
  private meter = new WebAudioMeter(
    (level) => this.emit('onAudioLevel', { level }),
    () => mockState.get().muted,
  );

  hello(): string {
    return 'hello from web';
  }

  async ping(): Promise<string> {
    this.emit('onStreamStatus', { status: 'idle', message: 'pong from web' });
    return 'pong';
  }

  private hang = false;

  async startPreview(config: VideoConfig): Promise<void> {
    this.installHooks();
    if (this.hang) {
      mockState.log('startPreview hangs (test hook)');
      return new Promise<void>(() => undefined);
    }
    mockState.log(
      `startPreview ${config.width}x${config.height}@${config.fps} ${config.source} ${config.orientation}`,
    );
    const streaming = this.isStreaming();
    mockState.set({
      config,
      previewing: true,
      bitrateKbps: config.bitrateKbps,
      targetKbps: streaming
        ? Math.min(mockState.get().targetKbps, config.bitrateKbps)
        : config.bitrateKbps,
    });
    if (!streaming) this.adaptive = initialAdaptiveState(config.bitrateKbps);
    this.emitDevice();
    this.meter.start();
  }

  async restartPreview(): Promise<void> {
    const config = mockState.get().config;
    mockState.log('restartPreview');
    this.emit('onPreviewStatus', { state: 'restarting', message: 'Restarting the camera…' });
    await new Promise((r) => setTimeout(r, 400));
    if (config) {
      await this.stopPreview();
      await this.startPreview(config);
    }
    mockState.set({ previewFrozen: false });
    this.emit('onPreviewStatus', { state: 'ok' });
  }

  async stopPreview(): Promise<void> {
    if (this.isStreaming()) return; // the camera keeps running while live, as on iOS
    mockState.log('stopPreview');
    mockState.set({ previewing: false });
    this.meter.stop();
  }

  async startStream(rtmpUrl: string, streamKey: string): Promise<void> {
    if (this.isStreaming()) throw new Error('Already streaming');
    if (!/^rtmps?:\/\/[^/\s]+/i.test(rtmpUrl)) {
      this.setStatus({ status: 'failed', message: `Invalid RTMP URL: ${rtmpUrl}` });
      throw new Error(`Invalid RTMP URL: ${rtmpUrl}`);
    }
    if (!streamKey) {
      this.setStatus({ status: 'failed', message: 'Missing stream key' });
      throw new Error('Missing stream key');
    }
    mockState.log(`startStream ${rtmpUrl} key=${'•'.repeat(Math.min(streamKey.length, 8))}`);
    const max = mockState.get().bitrateKbps;
    this.adaptive = initialAdaptiveState(max);
    mockState.set({ streamUrl: rtmpUrl, targetKbps: max });
    this.setStatus({ status: 'connecting', message: rtmpUrl });

    this.connectTimer = setTimeout(() => {
      this.connectTimer = null;
      if (mockState.get().network === 'down') {
        this.clearTimers();
        mockState.set({ streamUrl: null });
        this.setStatus({ status: 'failed', message: 'Network error: no connection' });
        return;
      }
      mockState.set({ streamStartedAt: Date.now() });
      this.setStatus({ status: 'live', message: 'mock stream (nothing is sent)' });
      this.statsTimer = setInterval(() => this.tick(), 1000);
    }, CONNECT_DELAY_MS);
  }

  async stopStream(): Promise<void> {
    mockState.log('stopStream');
    this.clearTimers();
    mockState.set({ streamStartedAt: null, streamUrl: null, brb: false });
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

  setFocusPoint(x: number, y: number): void {
    mockState.log(`setFocusPoint ${x.toFixed(2)},${y.toFixed(2)}`);
    mockState.set({ focus: { x, y } });
  }

  async requestPermissions(): Promise<PermissionResult> {
    const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const ask = async (constraints: MediaStreamConstraints) => {
      if (!media?.getUserMedia) return false;
      try {
        const stream = await media.getUserMedia(constraints);
        stream.getTracks().forEach((track) => track.stop());
        return true;
      } catch {
        return false;
      }
    };
    const result = { camera: await ask({ video: true }), microphone: await ask({ audio: true }) };
    mockState.log(`requestPermissions camera=${result.camera} microphone=${result.microphone}`);
    return result;
  }

  setTorch(on: boolean): void {
    mockState.log(`setTorch ${on}`);
    mockState.set({ torch: on });
  }

  setBitrate(kbps: number): void {
    mockState.log(`setBitrate ${kbps}`);
    this.adaptive = {
      ...this.adaptive,
      maxKbps: kbps,
      targetKbps: Math.min(this.adaptive.targetKbps, kbps),
    };
    mockState.set({ bitrateKbps: kbps, targetKbps: this.adaptive.targetKbps });
  }

  setOverlayLayers(layers: OverlayLayer[]): void {
    this.installHooks();
    const shown = layers.filter((l) => l.visible).map((l) => l.id);
    mockState.log(`setOverlayLayers [${shown.join(', ')}]`);
    for (const l of layers) if (l.board) this.feedBoard(l.id, l.board);
    keepBoards(new Set(layers.filter((l) => l.board).map((l) => l.id)));
    mockState.set({ layers });
  }

  updateOverlayBoard(id: string, board: BoardState): void {
    this.feedBoard(id, board);
    const layers = mockState.get().layers.map((l) => (l.id === id ? { ...l, board } : l));
    mockState.set({ layers });
  }

  async renderBoardImage(_id: string, board: BoardState, width: number): Promise<string> {
    return renderBoardDataUri(board, width);
  }

  /** Feeds a board its new state and logs a GOAL animation when one starts. */
  private feedBoard(id: string, board: BoardState): void {
    const before = getBoard(id)?.goalSide ?? null;
    const after = syncBoard(id, board).goalSide;
    if (after && after !== before) mockState.log(`GOAL animation ${after} (${id})`);
  }

  updateOverlayImage(id: string, uri: string): void {
    // Called every second while the clock runs, so it is not logged (it would flood the log).
    const layers = mockState.get().layers.map((l) => (l.id === id ? { ...l, uri } : l));
    mockState.set({ layers });
  }

  // MARK: simulation

  /** Test hook: change the simulated network. */
  setNetwork(network: MockNetwork): void {
    mockState.log(`network → ${network}`);
    mockState.set({ network });
    if (network === 'down' && mockState.get().status === 'live') this.startReconnect();
  }

  setThermal(thermal: ThermalState): void {
    mockState.set({ thermal });
    this.emitDevice();
  }

  setBattery(level: number | null, charging: boolean): void {
    this.batteryOverride = true;
    mockState.set({ batteryLevel: level, charging });
    this.emitDevice();
  }

  private isStreaming(): boolean {
    const { status } = mockState.get();
    return status === 'connecting' || status === 'live' || status === 'reconnecting';
  }

  /** Once a second while live: adaptive bitrate + stats, like the native engines. */
  private tick(): void {
    const s = mockState.get();
    if (s.status !== 'live') return;
    if (s.network === 'down') {
      this.startReconnect();
      return;
    }
    const congested = s.network === 'congested';
    // A congested link gets about 45% of the preset bitrate through.
    const capacity = congested ? s.bitrateKbps * 0.45 : Infinity;
    const sent = Math.min(this.adaptive.targetKbps, capacity);
    const next = adaptiveStep(this.adaptive, sent < this.adaptive.targetKbps, sent);
    if (next.targetKbps !== this.adaptive.targetKbps) {
      mockState.log(`adaptive bitrate ${this.adaptive.targetKbps} → ${next.targetKbps} kbps`);
    }
    this.adaptive = next;
    mockState.set({ targetKbps: next.targetKbps });

    const fps = s.config?.fps ?? 30;
    const jitter = 0.94 + Math.random() * 0.08;
    this.emit('onStreamStats', {
      bitrateKbps: Math.round(sent * jitter),
      targetBitrateKbps: next.targetKbps,
      fps: fps - (Math.random() < 0.1 ? 1 : 0),
      droppedFrames: 0,
      durationSec: s.streamStartedAt ? Math.floor((Date.now() - s.streamStartedAt) / 1000) : 0,
    });
  }

  private startReconnect(): void {
    if (this.reconnect) return;
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = null;
    this.reconnect = { startedAt: Date.now(), attempt: 0 };
    mockState.log('connection lost → reconnecting');
    this.scheduleAttempt();
  }

  private scheduleAttempt(): void {
    const r = this.reconnect;
    if (!r) return;
    r.attempt += 1;
    const elapsed = Date.now() - r.startedAt;
    const secondsLeft = Math.max(0, Math.ceil((RECONNECT_WINDOW_MS - elapsed) / 1000));
    if (elapsed >= RECONNECT_WINDOW_MS) {
      this.reconnect = null;
      this.clearTimers();
      mockState.set({ streamStartedAt: null, streamUrl: null });
      this.setStatus({
        status: 'failed',
        message: 'Connection lost: could not reconnect within 60 s',
      });
      return;
    }
    this.setStatus({
      status: 'reconnecting',
      message: `Attempt ${r.attempt}`,
      attempt: r.attempt,
      secondsLeft,
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (mockState.get().network === 'down') {
        this.scheduleAttempt();
        return;
      }
      // Network is back: the handshake takes a moment, then we're live again.
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.reconnect = null;
        mockState.log('reconnected');
        this.setStatus({ status: 'live', message: 'Reconnected' });
        this.statsTimer = setInterval(() => this.tick(), 1000);
      }, CONNECT_DELAY_MS);
    }, reconnectDelayMs(r.attempt));
  }

  private emitDevice(): void {
    const s = mockState.get();
    const event: DeviceStatusEvent = {
      thermal: s.thermal,
      batteryLevel: s.batteryLevel,
      charging: s.charging,
    };
    this.emit('onDeviceStatus', event);
  }

  private setStatus(event: StreamStatusEvent): void {
    mockState.set({ status: event.status });
    this.emit('onStreamStatus', event);
  }

  private clearTimers(): void {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    if (this.statsTimer) clearInterval(this.statsTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.connectTimer = null;
    this.statsTimer = null;
    this.reconnectTimer = null;
    this.reconnect = null;
  }

  /** Browser events and the console/test hook; installed on first use. */
  private installHooks(): void {
    if (this.hooksInstalled || typeof window === 'undefined') return;
    this.hooksInstalled = true;
    const w = window as unknown as Record<string, unknown>;
    w.__superliveMock = {
      setNetwork: (n: MockNetwork) => this.setNetwork(n),
      setThermal: (t: ThermalState) => this.setThermal(t),
      setBattery: (level: number | null, charging = false) => this.setBattery(level, charging),
      freezePreview: () => {
        mockState.log('preview frozen (test hook)');
        mockState.set({ previewFrozen: true });
        this.emit('onPreviewStatus', {
          state: 'failed',
          message: 'The camera stopped. Tap Restart camera, or close and reopen the app.',
        });
      },
      hangPreview: (on: boolean) => {
        this.hang = on;
      },
      setAudioLevel: (level: number | null) => {
        this.meter.forced = level;
      },
      state: () => mockState.get(),
    };
    window.addEventListener('offline', () => this.setNetwork('down'));
    window.addEventListener('online', () => this.setNetwork('ok'));
    document.addEventListener('visibilitychange', () => {
      const brb = document.hidden && this.isStreaming();
      if (brb !== mockState.get().brb) {
        mockState.log(brb ? 'page hidden → Be right back' : 'page visible → camera back');
        mockState.set({ brb });
      }
    });
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    nav
      .getBattery?.()
      .then((battery) => {
        const update = () => {
          if (this.batteryOverride) return;
          mockState.set({ batteryLevel: battery.level, charging: battery.charging });
          this.emitDevice();
        };
        battery.addEventListener('levelchange', update);
        battery.addEventListener('chargingchange', update);
        update();
      })
      .catch(() => undefined);
  }
}

export default registerWebModule(SuperliveEngineModule, 'SuperliveEngine');
