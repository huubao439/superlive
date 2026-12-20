import type {
  OverlayLayer,
  StreamStatus,
  ThermalState,
  VideoConfig,
} from '../SuperliveEngine.types';

/** Simulated network for testing reliability in the browser. */
export type MockNetwork = 'ok' | 'down' | 'congested';

/**
 * Shared state of the web mock engine. The module (calls from JS) writes it and the
 * `<EnginePreview />` web component reads it to draw the composited frame.
 */
export type MockEngineState = {
  config: VideoConfig | null;
  previewing: boolean;
  layers: OverlayLayer[];
  status: StreamStatus;
  streamUrl: string | null;
  streamStartedAt: number | null;
  muted: boolean;
  zoom: number;
  /** Last tap-to-focus point (0…1 of the frame), or null. */
  focus: { x: number; y: number } | null;
  torch: boolean;
  facing: 'back' | 'front';
  /** Preset (maximum) bitrate set by startPreview/setBitrate. */
  bitrateKbps: number;
  /** Current adaptive target. */
  targetKbps: number;
  network: MockNetwork;
  thermal: ThermalState;
  batteryLevel: number | null;
  charging: boolean;
  /** Page hidden while live: the preview shows the "Be right back" card. */
  brb: boolean;
  /** Test hook: the preview stops updating, as a stuck camera would. */
  previewFrozen: boolean;
  /** Last engine calls, newest last. Shown by `<EnginePreview showLog />`. */
  log: string[];
};

const MAX_LOG = 40;

let state: MockEngineState = {
  config: null,
  previewing: false,
  layers: [],
  status: 'idle',
  streamUrl: null,
  streamStartedAt: null,
  muted: false,
  zoom: 1,
  focus: null,
  torch: false,
  facing: 'back',
  bitrateKbps: 0,
  targetKbps: 0,
  network: 'ok',
  thermal: 'nominal',
  batteryLevel: null,
  charging: false,
  brb: false,
  previewFrozen: false,
  log: [],
};

const listeners = new Set<() => void>();

export const mockState = {
  get: (): MockEngineState => state,
  set(patch: Partial<MockEngineState>): void {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  log(line: string): void {
    const time = new Date().toLocaleTimeString([], { hour12: false });
    const log = [...state.log, `${time} ${line}`].slice(-MAX_LOG);
    mockState.set({ log });
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
