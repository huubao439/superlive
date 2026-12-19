/**
 * Public contract of the SuperLive streaming engine.
 * Identical on web (mock), Android (RootEncoder) and iOS (HaishinKit):
 * app code never branches by platform.
 *
 * M0: only `hello()` and `ping()` are implemented natively.
 * The rest of the API is declared here so M1–M3 fill it in without changing callers.
 */

export type VideoConfig = {
  width: number;
  height: number;
  fps: 30 | 60;
  bitrateKbps: number;
  orientation: 'landscape' | 'portrait';
  source: 'camera' | 'testPattern';
};

export type OverlayLayer = {
  id: string;
  /** Local PNG file URI (file://…) on native, blob:/data: URI on web. */
  uri: string;
  /** Position and size as fractions (0..1) of the output frame. */
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
  zIndex: number;
};

export type StreamStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'failed' | 'stopped';

export type StreamStatusEvent = {
  status: StreamStatus;
  message?: string;
};

export type StreamStatsEvent = {
  bitrateKbps: number;
  fps: number;
  droppedFrames: number;
  durationSec: number;
};

export type SuperliveEngineEvents = {
  onStreamStatus: (event: StreamStatusEvent) => void;
  onStreamStats: (event: StreamStatsEvent) => void;
};

/** Engine API planned for M1+ (not yet implemented natively). */
export interface SuperliveEngineApi {
  startPreview(viewTag: number, config: VideoConfig): Promise<void>;
  stopPreview(): Promise<void>;
  startStream(rtmpUrl: string, streamKey: string): Promise<void>;
  stopStream(): Promise<void>;
  switchCamera(): Promise<void>;
  setMicMuted(muted: boolean): void;
  setZoom(level: number): void;
  setBitrate(kbps: number): void;
  setOverlayLayers(layers: OverlayLayer[]): void;
  updateOverlayImage(id: string, uri: string): void;
}
