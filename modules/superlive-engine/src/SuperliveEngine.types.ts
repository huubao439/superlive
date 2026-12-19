/**
 * Public contract of the SuperLive streaming engine.
 * Identical on web (mock), Android (RootEncoder) and iOS (HaishinKit):
 * app code never branches by platform.
 *
 * Status: web mock implements everything (M1). iOS fills it in at M3.
 *
 * Change from the original brief: `startPreview` takes no view tag. The engine has exactly one
 * preview surface, the `<EnginePreview />` component, which attaches itself to the engine when it
 * mounts. That avoids passing React view tags across the bridge (Expo Modules has no documented
 * way to resolve a tag passed as a plain argument).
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
  /** Local PNG file URI (file://…) on native, data: URI on web. */
  uri: string;
  /** Position and size as fractions (0..1) of the output frame. */
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
  zIndex: number;
  /**
   * Optional ticker mode: the image is drawn at height `h` (keeping its aspect ratio), tiled
   * horizontally inside the x/y/w/h box and scrolled right-to-left at `speed` frame-widths per
   * second. Used for the banner's scrolling ticker so it does not need re-capturing every frame.
   */
  scroll?: { speed: number };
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

export interface SuperliveEngineApi {
  /** Starts the camera (or test pattern) and shows the composited output in `<EnginePreview />`. */
  startPreview(config: VideoConfig): Promise<void>;
  stopPreview(): Promise<void>;
  startStream(rtmpUrl: string, streamKey: string): Promise<void>;
  stopStream(): Promise<void>;
  switchCamera(): Promise<void>;
  setMicMuted(muted: boolean): void;
  setZoom(level: number): void;
  setBitrate(kbps: number): void;
  /** Full replace of all overlay layers. */
  setOverlayLayers(layers: OverlayLayer[]): void;
  /** Fast path: swap one layer's image (scoreboard clock tick) without touching the others. */
  updateOverlayImage(id: string, uri: string): void;
}

export type EnginePreviewProps = {
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
  /** Web mock only: show the last engine calls on top of the preview. */
  showLog?: boolean;
};
