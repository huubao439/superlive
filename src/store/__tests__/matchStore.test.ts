import { elapsedMs } from '../../match/clock';
import { useMatchStore } from '../matchStore';

describe('matchStore', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: 1_000_000 });
    useMatchStore.getState().newMatch();
  });
  afterEach(() => jest.useRealTimers());

  it('changes scores and never goes below zero', () => {
    const s = useMatchStore.getState();
    s.changeScore('home', 1);
    s.changeScore('home', 1);
    s.changeScore('away', -1);
    expect(useMatchStore.getState().homeScore).toBe(2);
    expect(useMatchStore.getState().awayScore).toBe(0);
  });

  it('runs the clock through a match', () => {
    const s = useMatchStore.getState();
    s.toggleClock();
    jest.setSystemTime(1_000_000 + 45 * 60_000);
    expect(elapsedMs(useMatchStore.getState().clock, Date.now())).toBe(45 * 60_000);

    s.setAddedMin(3);
    s.nextPeriod(); // → HT: clock pauses, added time clears
    let st = useMatchStore.getState();
    expect(st.period).toBe('HT');
    expect(st.clock.running).toBe(false);
    expect(st.addedMin).toBe(0);

    s.nextPeriod(); // → 2H: clock resets to the start of the half
    st = useMatchStore.getState();
    expect(st.period).toBe('2H');
    expect(elapsedMs(st.clock, Date.now())).toBe(0);

    s.nextPeriod();
    expect(useMatchStore.getState().period).toBe('FT');
  });

  it('clamps added time to 0..30', () => {
    useMatchStore.getState().setAddedMin(-2);
    expect(useMatchStore.getState().addedMin).toBe(0);
    useMatchStore.getState().setAddedMin(99);
    expect(useMatchStore.getState().addedMin).toBe(30);
  });
});

describe('match setup', () => {
  it('edits teams and keeps them across a new match', () => {
    const s = useMatchStore.getState();
    s.updateTeam('home', { name: 'Tigers', code: 'TIG' });
    s.updateSetup({ tournament: 'Cup', halfLengthMin: 30 });
    s.changeScore('home', 1);
    s.newMatch();
    const after = useMatchStore.getState();
    expect(after.homeScore).toBe(0);
    expect(after.setup.home).toMatchObject({ name: 'Tigers', code: 'TIG' });
    expect(after.setup).toMatchObject({ tournament: 'Cup', halfLengthMin: 30 });
  });
});
