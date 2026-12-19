import type { OverlayLayer, StreamStatus, VideoConfig } from '../SuperliveEngine.types';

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
  facing: 'back' | 'front';
  bitrateKbps: number;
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
  facing: 'back',
  bitrateKbps: 0,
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
