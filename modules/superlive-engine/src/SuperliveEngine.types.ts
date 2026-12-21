/**
 * Public contract of the SuperLive streaming engine.
 * Identical on web (mock), Android (RootEncoder) and iOS (HaishinKit):
 * app code never branches by platform.
 *
 * Status: web mock and iOS (HaishinKit) implement everything; Android is a stub (on hold).
 *
 * Change from the original brief: `startPreview` takes no view tag. The engine has exactly one
 * preview surface, the `<EnginePreview />` component, which attaches itself to the engine when it
 * mounts. That avoids passing React view tags across the bridge (Expo Modules has no documented
 * way to resolve a tag passed as a plain argument).
 */

export type VideoConfig = {
  width: number;
  height: number;
  fps: 24 | 25 | 30 | 50 | 60;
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
  /**
   * Optional animated scoreboard drawn by the engine itself every frame (so its GOAL animation is
   * part of the outgoing video). When set, `uri` is ignored by the engine: the board is rendered
   * natively inside the x/y/w/h box (aspect BOARD_ASPECT, left-aligned).
   */
  board?: BoardState;
};

/** Design width:height of the engine-drawn scoreboard box (1504 x 298 design pixels). */
export const BOARD_ASPECT = 1504 / 298;

/**
 * State of an engine-drawn scoreboard ("OTSV" design). Pass new totals, never deltas: when a
 * score goes up and `effects` is on, the engine plays the 5 s GOAL animation for that side
 * (the new number appears at the end); when it goes down, a running animation stops at once.
 * The first state a layer gets never animates (app restart, new match).
 */
export type BoardState = {
  design: 'otsv';
  home: number;
  away: number;
  homeName: string;
  awayName: string;
  /** CSS hex colours, e.g. "#bb0e68". */
  homeColor: string;
  awayColor: string;
  awayTextColor: string;
  /** Text in the clock box, e.g. "25:04". */
  clock: string;
  effects: boolean;
  /** Custom middle logo (file:// URI on iOS, data/blob URI on web); empty = the OTSV logo. */
  logoUri?: string;
};

export type StreamStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'failed' | 'stopped';

export type StreamStatusEvent = {
  status: StreamStatus;
  /** Human-readable detail: the error for `failed`, "Attempt n" for `reconnecting`. */
  message?: string;
  /** `reconnecting` only: 1-based attempt number and the time left before giving up. */
  attempt?: number;
  secondsLeft?: number;
};

export type StreamStatsEvent = {
  /** What actually went out over the network in the last second. */
  bitrateKbps: number;
  /** What the encoder is set to now (adaptive bitrate lowers it when the network struggles). */
  targetBitrateKbps: number;
  fps: number;
  droppedFrames: number;
  durationSec: number;
};

export type ThermalState = 'nominal' | 'fair' | 'serious' | 'critical';

/** Sent when the preview starts and whenever heat or battery changes. */
export type DeviceStatusEvent = {
  thermal: ThermalState;
  /** 0..1, or null when unknown (simulator, desktop browser without the Battery API). */
  batteryLevel: number | null;
  charging: boolean;
};

/**
 * The preview watchdog: `restarting` while the engine restarts a camera that stopped sending frames,
 * `failed` when that did not help (the app then offers "Restart camera"), `ok` once frames flow.
 */
export type PreviewStatusEvent = {
  state: 'ok' | 'restarting' | 'failed';
  message?: string;
};

/** Microphone level, 0 (silent or muted) … 1 (very loud), about 10 times a second while previewing. */
export type AudioLevelEvent = { level: number };

export type SuperliveEngineEvents = {
  onAudioLevel: (event: AudioLevelEvent) => void;
  onStreamStatus: (event: StreamStatusEvent) => void;
  onStreamStats: (event: StreamStatsEvent) => void;
  onDeviceStatus: (event: DeviceStatusEvent) => void;
  onPreviewStatus: (event: PreviewStatusEvent) => void;
};

/** Whether the app may use the camera and the microphone. */
export type PermissionResult = { camera: boolean; microphone: boolean };

export interface SuperliveEngineApi {
  /** Starts the camera (or test pattern) and shows the composited output in `<EnginePreview />`. */
  startPreview(config: VideoConfig): Promise<void>;
  stopPreview(): Promise<void>;
  /**
   * Restarts the camera cleanly, as reopening the app does. While streaming only the camera is
   * re-attached, so the stream stays up. The engine also does this itself when frames stop.
   */
  restartPreview(): Promise<void>;
  startStream(rtmpUrl: string, streamKey: string): Promise<void>;
  stopStream(): Promise<void>;
  switchCamera(): Promise<void>;
  setMicMuted(muted: boolean): void;
  setZoom(level: number): void;
  /**
   * Focus and exposure on a point of the picture, like tapping in a camera app. x, y are 0…1
   * across the video frame as it is shown (top-left origin, mirrored for the front camera).
   */
  setFocusPoint(x: number, y: number): void;
  /** Camera flash as a continuous light (back camera only; ignored when unsupported). */
  setTorch(on: boolean): void;
  /**
   * Asks for camera and microphone access now (the system asks only once; afterwards this just
   * reports the answer). Used by the first-launch intro.
   */
  requestPermissions(): Promise<PermissionResult>;
  /** Sets the preset bitrate; adaptive bitrate may go below it but never above. */
  setBitrate(kbps: number): void;
  /** Full replace of all overlay layers. */
  setOverlayLayers(layers: OverlayLayer[]): void;
  /** Fast path: swap one layer's image (scoreboard clock tick) without touching the others. */
  updateOverlayImage(id: string, uri: string): void;
  /** Fast path for an engine-drawn scoreboard: new score / names / clock for one board layer. */
  updateOverlayBoard(id: string, board: BoardState): void;
  /**
   * Draws a board at rest (no animation) to a PNG for the editor and thumbnails, `width` pixels
   * wide. Resolves a file:// URI on iOS (the previous image of the same id is deleted) or a data:
   * URI on web.
   */
  renderBoardImage(id: string, board: BoardState, width: number): Promise<string>;
}

export type EnginePreviewProps = {
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
  /** Web mock only: show the last engine calls on top of the preview. */
  showLog?: boolean;
};
