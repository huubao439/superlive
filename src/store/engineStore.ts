import { create } from 'zustand';

import type { StreamStatusEvent } from '../../modules/superlive-engine/src/SuperliveEngine.types';

type EngineState = {
  /** Result of the engine's hello() smoke test, or an error description. */
  greeting: string | null;
  greetingError: string | null;
  status: StreamStatusEvent;
  setGreeting: (greeting: string) => void;
  setGreetingError: (message: string) => void;
  setStatus: (status: StreamStatusEvent) => void;
};

export const useEngineStore = create<EngineState>()((set) => ({
  greeting: null,
  greetingError: null,
  status: { status: 'idle' },
  setGreeting: (greeting) => set({ greeting, greetingError: null }),
  setGreetingError: (greetingError) => set({ greeting: null, greetingError }),
  setStatus: (status) => set({ status }),
}));
