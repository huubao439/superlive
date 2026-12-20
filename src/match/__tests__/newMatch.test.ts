import { STOPPED_CLOCK } from '../clock';
import {
  isFreshMatch,
  liveTargetKey,
  NEW_MATCH_GAP_MS,
  shouldStartNewMatch,
  type MatchSnapshot,
} from '../newMatch';

const fresh: MatchSnapshot = {
  homeScore: 0,
  awayScore: 0,
  period: '1H',
  clock: STOPPED_CLOCK,
  addedMin: 0,
};
const played: MatchSnapshot = {
  homeScore: 3,
  awayScore: 4,
  period: '2H',
  clock: { running: true, startedAt: 1_000, accumulatedMs: 45 * 60_000 },
  addedMin: 2,
};
const NOW = 10_000_000;

describe('new match on GO LIVE', () => {
  it('knows a fresh match', () => {
    expect(isFreshMatch(fresh)).toBe(true);
    expect(isFreshMatch(played)).toBe(false);
    expect(isFreshMatch({ ...fresh, clock: { ...STOPPED_CLOCK, accumulatedMs: 1 } })).toBe(false);
    expect(isFreshMatch({ ...fresh, period: 'FT' })).toBe(false);
  });

  it('leaves a fresh match alone', () => {
    expect(shouldStartNewMatch(fresh, { key: null, at: null }, 'key:a', NOW)).toBe(false);
  });

  it('resets an old match on the first live, another target or after a long gap', () => {
    expect(shouldStartNewMatch(played, { key: null, at: null }, 'key:a', NOW)).toBe(true);
    expect(shouldStartNewMatch(played, { key: 'key:b', at: NOW - 1000 }, 'key:a', NOW)).toBe(true);
    expect(
      shouldStartNewMatch(played, { key: 'key:a', at: NOW - NEW_MATCH_GAP_MS - 1 }, 'key:a', NOW),
    ).toBe(true);
  });

  it('keeps the score when going live again to the same target soon after', () => {
    expect(shouldStartNewMatch(played, { key: 'key:a', at: NOW - 60_000 }, 'key:a', NOW)).toBe(
      false,
    );
  });

  it('keys targets by destination, broadcast or live video', () => {
    expect(liveTargetKey({ kind: 'key', destinationId: 'd1', name: 'x', platform: 'custom' })).toBe(
      'key:d1',
    );
    expect(
      liveTargetKey({ kind: 'youtube', broadcastId: 'b1', title: 't', privacy: 'private' }),
    ).toBe('youtube:b1');
  });
});
