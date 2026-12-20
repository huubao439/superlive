import { useMatchStore } from '../../store/matchStore';
import { elapsedMs, formatClock, parseMmSs } from '../clock';
import { isFreshMatch } from '../newMatch';

describe('setting the clock by hand', () => {
  it('reads minutes:seconds', () => {
    expect(parseMmSs('25:00')).toBe(25 * 60_000);
    expect(parseMmSs('25')).toBe(25 * 60_000);
    expect(parseMmSs(' 7:05 ')).toBe(425_000);
    expect(parseMmSs('105:30')).toBe(6_330_000);
    expect(parseMmSs('25:60')).toBeNull();
    expect(parseMmSs('ab')).toBeNull();
    expect(parseMmSs('')).toBeNull();
  });

  it('shows exactly the time that was set, then counts on', () => {
    // 2nd half of 45-minute halves would start at 45:00; set to 25:00 instead.
    expect(formatClock('2H', 0, 45, 25 * 60_000).main).toBe('25:00');
    expect(formatClock('2H', 61_000, 45, 25 * 60_000).main).toBe('26:01');
    expect(formatClock('1H', 0, 45, 12 * 60_000 + 34_000).main).toBe('12:34');
  });

  it('still stops at the end of the half and counts stoppage time', () => {
    // 25-minute halves: the 2nd half ends at 50:00.
    expect(formatClock('2H', 26 * 60_000, 25, 25 * 60_000)).toEqual({
      main: '50:00',
      extra: '+1:00',
    });
    // Without a set time nothing changes.
    expect(formatClock('2H', 0, 25).main).toBe('25:00');
    expect(formatClock('1H', 46 * 60_000, 45)).toEqual({ main: '45:00', extra: '+1:00' });
  });

  it('the store keeps the clock running or paused, and a new half drops the set time', () => {
    const m = useMatchStore.getState();
    m.newMatch();
    m.setPeriod('2H');
    m.toggleClock();
    useMatchStore.getState().setClockTo(25 * 60_000);
    let s = useMatchStore.getState();
    expect(s.clock.running).toBe(true);
    expect(s.clockSetAtMs).toBe(25 * 60_000);
    expect(
      formatClock(s.period, elapsedMs(s.clock, Date.now()), s.setup.halfLengthMin, s.clockSetAtMs)
        .main,
    ).toBe('25:00');
    expect(isFreshMatch(s)).toBe(false);
    s.setPeriod('FT');
    s = useMatchStore.getState();
    expect(s.clockSetAtMs).toBeNull();
    s.newMatch();
    expect(useMatchStore.getState().clockSetAtMs).toBeNull();
  });
});
