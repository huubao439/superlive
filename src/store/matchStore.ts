import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '../lib/storage';
import {
  adjustClock,
  clockForPeriod,
  nextPeriod,
  STOPPED_CLOCK,
  toggleClock,
  type ClockState,
  type Period,
} from '../match/clock';

export type Side = 'home' | 'away';

type MatchState = {
  homeScore: number;
  awayScore: number;
  period: Period;
  clock: ClockState;
  /** Announced stoppage time in minutes (the fourth official's board); 0 hides it. */
  addedMin: number;
  changeScore: (side: Side, delta: number) => void;
  toggleClock: () => void;
  resetClock: () => void;
  adjustClock: (deltaMs: number) => void;
  setPeriod: (period: Period) => void;
  nextPeriod: () => void;
  setAddedMin: (min: number) => void;
  newMatch: () => void;
};

const initial = {
  homeScore: 0,
  awayScore: 0,
  period: '1H' as Period,
  clock: STOPPED_CLOCK,
  addedMin: 0,
};

/**
 * Live match data (score, clock, period). Persisted so a running clock survives the app being
 * killed: the clock is stored as timestamps, not as a counter (see match/clock.ts).
 */
export const useMatchStore = create<MatchState>()(
  persist(
    (set, get) => ({
      ...initial,
      changeScore: (side, delta) =>
        set((s) =>
          side === 'home'
            ? { homeScore: Math.max(0, s.homeScore + delta) }
            : { awayScore: Math.max(0, s.awayScore + delta) },
        ),
      toggleClock: () => set((s) => ({ clock: toggleClock(s.clock, Date.now()) })),
      resetClock: () => set({ clock: STOPPED_CLOCK }),
      adjustClock: (deltaMs) => set((s) => ({ clock: adjustClock(s.clock, deltaMs, Date.now()) })),
      setPeriod: (period) =>
        set((s) => ({
          period,
          clock: clockForPeriod(s.clock, s.period, period, Date.now()),
          addedMin: period === s.period ? s.addedMin : 0,
        })),
      nextPeriod: () => get().setPeriod(nextPeriod(get().period)),
      setAddedMin: (min) => set({ addedMin: Math.max(0, Math.min(30, min)) }),
      newMatch: () => set({ ...initial }),
    }),
    {
      name: 'superlive.match',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({
        homeScore: s.homeScore,
        awayScore: s.awayScore,
        period: s.period,
        clock: s.clock,
        addedMin: s.addedMin,
      }),
    },
  ),
);
