import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '../lib/storage';
import type { LiveTarget } from './liveTargetStore';

type LiveSessionState = {
  /**
   * What is streaming now, saved so a live cut short by the app closing or crashing can be resumed
   * on the next launch. Holds ids and names only: stream keys stay in secure storage / memory.
   */
  target: LiveTarget | null;
  startedAt: number | null;
  begin: (target: LiveTarget) => void;
  end: () => void;
};

export const useLiveSessionStore = create<LiveSessionState>()(
  persist(
    (set) => ({
      target: null,
      startedAt: null,
      begin: (target) => set({ target, startedAt: Date.now() }),
      end: () => set({ target: null, startedAt: null }),
    }),
    {
      name: 'superlive.liveSession',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({ target: s.target, startedAt: s.startedAt }),
    },
  ),
);
