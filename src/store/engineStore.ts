import { create } from 'zustand';

import type {
  DeviceStatusEvent,
  PreviewStatusEvent,
  StreamStatsEvent,
  StreamStatusEvent,
} from '../engine';

type EngineState = {
  /** Result of the engine's hello() smoke test, or an error description. */
  greeting: string | null;
  greetingError: string | null;
  status: StreamStatusEvent;
  stats: StreamStatsEvent | null;
  /** Heat and battery, from the engine (null until the first preview). */
  device: DeviceStatusEvent | null;
  /** Camera health: the engine's watchdog, or the app when startPreview hangs or fails. */
  preview: PreviewStatusEvent;
  /** Microphone level 0…1 (the live screen's mic button). */
  audioLevel: number;
  /**
   * Estimated upload of the current stream in bytes (sum of reported bitrates over time; the
   * engine has no byte counter). Reset when a new stream starts.
   */
  sentBytes: number;
  setGreeting: (greeting: string) => void;
  setGreetingError: (message: string) => void;
  setStatus: (status: StreamStatusEvent) => void;
  setStats: (stats: StreamStatsEvent | null) => void;
  setDevice: (device: DeviceStatusEvent) => void;
  setPreview: (preview: PreviewStatusEvent) => void;
  setAudioLevel: (level: number) => void;
};

export const useEngineStore = create<EngineState>()((set) => ({
  greeting: null,
  greetingError: null,
  status: { status: 'idle' },
  stats: null,
  device: null,
  preview: { state: 'ok' },
  audioLevel: 0,
  sentBytes: 0,
  setGreeting: (greeting) => set({ greeting, greetingError: null }),
  setGreetingError: (greetingError) => set({ greeting: null, greetingError }),
  setStatus: (status) =>
    set((s) => ({
      status,
      // Stats belong to a running stream; clear them when it ends.
      stats: status.status === 'stopped' || status.status === 'failed' ? null : s.stats,
    })),
  setStats: (stats) =>
    set((s) => {
      if (!stats) return { stats };
      const prev = s.stats;
      // A duration that went backwards is a new stream.
      const restarted = !prev || stats.durationSec < prev.durationSec;
      const dt = restarted ? stats.durationSec : stats.durationSec - prev.durationSec;
      const added = (Math.max(0, stats.bitrateKbps) * 1000 * Math.min(dt, 5)) / 8;
      return { stats, sentBytes: (restarted ? 0 : s.sentBytes) + added };
    }),
  setDevice: (device) => set({ device }),
  setPreview: (preview) => set({ preview }),
  setAudioLevel: (audioLevel) => set({ audioLevel }),
}));

/** True while a stream is connecting, live or reconnecting. */
export function isStreamActive(status: StreamStatusEvent['status']): boolean {
  return status === 'connecting' || status === 'live' || status === 'reconnecting';
}
