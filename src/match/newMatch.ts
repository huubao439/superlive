import type { LiveTarget } from '../store/liveTargetStore';
import type { ClockState, Period } from './clock';

/** A live that starts this long after the last one is a new match, even to the same target. */
export const NEW_MATCH_GAP_MS = 20 * 60 * 1000;

/** Score, period and clock: what GO LIVE resets and Undo puts back. */
export type MatchSnapshot = {
  homeScore: number;
  awayScore: number;
  period: Period;
  clock: ClockState;
  addedMin: number;
};

/** The last live: which target it went to and when it was last seen live (epoch ms). */
export type LastLive = { key: string | null; at: number | null };

/** Same event / destination → same key. */
export function liveTargetKey(target: LiveTarget): string {
  switch (target.kind) {
    case 'key':
      return `key:${target.destinationId}`;
    case 'youtube':
      return `youtube:${target.broadcastId}`;
    case 'facebook':
      return `facebook:${target.liveVideoId}`;
  }
}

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

/**
 * GO LIVE starts a new match (score 0-0, clock reset) unless the match is already fresh, or this
 * is the same event / destination as the last live and it was live less than 20 minutes ago
 * (a restart after a problem keeps the score).
 */
export function shouldStartNewMatch(
  match: MatchSnapshot,
  last: LastLive,
  key: string,
  now: number,
): boolean {
  if (isFreshMatch(match)) return false;
  const recent = last.at !== null && now - last.at < NEW_MATCH_GAP_MS;
  return !(last.key === key && recent);
}
