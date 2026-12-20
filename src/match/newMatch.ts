import type { ClockState, Period } from './clock';

/** Score, period and clock: what Next on the setup screen resets. */
export type MatchSnapshot = {
  homeScore: number;
  awayScore: number;
  period: Period;
  clock: ClockState;
  addedMin: number;
  /** The clock was set by hand to this time (Match panel), or null. */
  clockSetAtMs?: number | null;
};

/** 0-0, first half, clock at zero and stopped, no added time. */
export function isFreshMatch(m: MatchSnapshot): boolean {
  return (
    m.homeScore === 0 &&
    m.awayScore === 0 &&
    m.period === '1H' &&
    !m.clock.running &&
    m.clock.accumulatedMs === 0 &&
    m.addedMin === 0 &&
    (m.clockSetAtMs ?? null) === null
  );
}
