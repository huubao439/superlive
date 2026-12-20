import { useMatchStore } from '../../store/matchStore';
import { STOPPED_CLOCK } from '../clock';
import { isFreshMatch, type MatchSnapshot } from '../newMatch';

const fresh: MatchSnapshot = {
  homeScore: 0,
  awayScore: 0,
  period: '1H',
  clock: STOPPED_CLOCK,
  addedMin: 0,
};

describe('new match when a live starts', () => {
  beforeEach(() => {
    useMatchStore.getState().newMatch();
    useMatchStore.getState().clearNewMatchUndo();
  });

  it('knows a fresh match', () => {
    expect(isFreshMatch(fresh)).toBe(true);
    expect(isFreshMatch({ ...fresh, homeScore: 1 })).toBe(false);
    expect(isFreshMatch({ ...fresh, clock: { ...STOPPED_CLOCK, accumulatedMs: 1 } })).toBe(false);
    expect(isFreshMatch({ ...fresh, period: 'FT' })).toBe(false);
  });

  it('resets a played match and keeps it for Undo', () => {
    const m = useMatchStore.getState();
    m.changeScore('home', 3);
    m.changeScore('away', 4);
    m.toggleClock();
    expect(useMatchStore.getState().startNewMatch()).toBe(true);
    let s = useMatchStore.getState();
    expect([s.homeScore, s.awayScore, s.clock.running, s.clock.accumulatedMs]).toEqual([
      0,
      0,
      false,
      0,
    ]);
    expect(s.newMatchUndo?.homeScore).toBe(3);
    s.undoNewMatch();
    s = useMatchStore.getState();
    expect([s.homeScore, s.awayScore, s.clock.running]).toEqual([3, 4, true]);
    expect(s.newMatchUndo).toBeNull();
  });

  it('does nothing for a match that is already fresh', () => {
    expect(useMatchStore.getState().startNewMatch()).toBe(false);
    expect(useMatchStore.getState().newMatchUndo).toBeNull();
  });
});
