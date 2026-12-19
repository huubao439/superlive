import { create } from 'zustand';

import type { DeviceStatusEvent, StreamStatsEvent, StreamStatusEvent } from '../engine';

type EngineState = {
  /** Result of the engine's hello() smoke test, or an error description. */
  greeting: string | null;
  greetingError: string | null;
  status: StreamStatusEvent;
  stats: StreamStatsEvent | null;
  /** Heat and battery, from the engine (null until the first preview). */
  device: DeviceStatusEvent | null;
  setGreeting: (greeting: string) => void;
  setGreetingError: (message: string) => void;
  setStatus: (status: StreamStatusEvent) => void;
  setStats: (stats: StreamStatsEvent | null) => void;
  setDevice: (device: DeviceStatusEvent) => void;
};

export const useEngineStore = create<EngineState>()((set) => ({
  greeting: null,
  greetingError: null,
  status: { status: 'idle' },
  stats: null,
  device: null,
  setGreeting: (greeting) => set({ greeting, greetingError: null }),
  setGreetingError: (greetingError) => set({ greeting: null, greetingError }),
  setStatus: (status) =>
    set((s) => ({
      status,
      // Stats belong to a running stream; clear them when it ends.
      stats: status.status === 'stopped' || status.status === 'failed' ? null : s.stats,
    })),
  setStats: (stats) => set({ stats }),
  setDevice: (device) => set({ device }),
}));

/** True while a stream is connecting, live or reconnecting. */
export function isStreamActive(status: StreamStatusEvent['status']): boolean {
  return status === 'connecting' || status === 'live' || status === 'reconnecting';
}
