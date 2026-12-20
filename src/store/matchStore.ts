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
import { isFreshMatch } from '../match/newMatch';
import { DEFAULT_SETUP } from '../overlay/defaults';
import type { MatchSetup, Team } from '../overlay/types';

export type Side = 'home' | 'away';

type MatchState = {
  /** Teams, tournament and half length (shared by all scoreboards and HTML overlays). */
  setup: MatchSetup;
  updateSetup: (patch: Partial<Omit<MatchSetup, 'home' | 'away'>>) => void;
  updateTeam: (side: Side, patch: Partial<Team>) => void;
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
  /** Time the clock was set to by hand (shown time = this + time counted since); null = auto. */
  clockSetAtMs: number | null;
  /** Sets the shown clock to `ms` (e.g. 25:00 for the second half); keeps it running or paused. */
  setClockTo: (ms: number) => void;
  setPeriod: (period: Period) => void;
  nextPeriod: () => void;
  setAddedMin: (min: number) => void;
  newMatch: () => void;
  /**
   * Starting a live (Next on the setup screen) starts a new match: score 0-0, first half, clock
   * reset. Returns false when the match was already fresh.
   */
  startNewMatch: () => boolean;
};

const initial = {
  homeScore: 0,
  awayScore: 0,
  period: '1H' as Period,
  clock: STOPPED_CLOCK,
  addedMin: 0,
  clockSetAtMs: null as number | null,
};

/**
 * Live match data (score, clock, period). Persisted so a running clock survives the app being
 * killed: the clock is stored as timestamps, not as a counter (see match/clock.ts).
 */
export const useMatchStore = create<MatchState>()(
  persist(
    (set, get) => ({
      ...initial,
      setup: DEFAULT_SETUP,
      updateSetup: (patch) => set((s) => ({ setup: { ...s.setup, ...patch } })),
      updateTeam: (side, patch) =>
        set((s) => ({ setup: { ...s.setup, [side]: { ...s.setup[side], ...patch } } })),
      changeScore: (side, delta) =>
        set((s) =>
          side === 'home'
            ? { homeScore: Math.max(0, s.homeScore + delta) }
            : { awayScore: Math.max(0, s.awayScore + delta) },
        ),
      toggleClock: () => set((s) => ({ clock: toggleClock(s.clock, Date.now()) })),
      resetClock: () => set({ clock: STOPPED_CLOCK, clockSetAtMs: null }),
      setClockTo: (ms) =>
        set((s) => ({
          clockSetAtMs: Math.max(0, Math.round(ms)),
          clock: s.clock.running
            ? { running: true, startedAt: Date.now(), accumulatedMs: 0 }
            : { running: false, startedAt: null, accumulatedMs: 0 },
        })),
      adjustClock: (deltaMs) => set((s) => ({ clock: adjustClock(s.clock, deltaMs, Date.now()) })),
      setPeriod: (period) =>
        set((s) => ({
          period,
          clock: clockForPeriod(s.clock, s.period, period, Date.now()),
          clockSetAtMs: period === s.period ? s.clockSetAtMs : null,
          addedMin: period === s.period ? s.addedMin : 0,
        })),
      nextPeriod: () => get().setPeriod(nextPeriod(get().period)),
      setAddedMin: (min) => set({ addedMin: Math.max(0, Math.min(30, min)) }),
      newMatch: () => set({ ...initial }),
      startNewMatch: () => {
        if (isFreshMatch(get())) return false;
        set({ ...initial });
        return true;
      },
    }),
    {
      name: 'superlive.match',
      version: 2,
      // v1 had no setup (teams lived in overlay presets): start from the defaults.
      migrate: (state) => ({ setup: DEFAULT_SETUP, ...(state as object) }) as MatchState,
      storage: persistStorage,
      partialize: (s) => ({
        setup: s.setup,
        homeScore: s.homeScore,
        awayScore: s.awayScore,
        period: s.period,
        clock: s.clock,
        addedMin: s.addedMin,
        clockSetAtMs: s.clockSetAtMs,
      }),
    },
  ),
);
