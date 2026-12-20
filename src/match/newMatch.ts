import type { ClockState, Period } from './clock';

/** Score, period and clock: what Next resets and Undo puts back. */
export type MatchSnapshot = {
  homeScore: number;
  awayScore: number;
  period: Period;
  clock: ClockState;
  addedMin: number;
};

export function snapshotOf(m: MatchSnapshot): MatchSnapshot {
  return {
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    period: m.period,
    clock: m.clock,
    addedMin: m.addedMin,
  };
}

/** 0-0, first half, clock at zero and stopped, no added time. */
export function isFreshMatch(m: MatchSnapshot): boolean {
  return (
    m.homeScore === 0 &&
    m.awayScore === 0 &&
    m.period === '1H' &&
    !m.clock.running &&
    m.clock.accumulatedMs === 0 &&
    m.addedMin === 0
  );
}
