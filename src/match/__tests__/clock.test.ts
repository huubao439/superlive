import {
  adjustClock,
  clockForPeriod,
  elapsedMs,
  formatClock,
  nextPeriod,
  pauseClock,
  startClock,
  STOPPED_CLOCK,
  toggleClock,
} from '../clock';

const MIN = 60_000;

describe('match clock', () => {
  it('counts only while running, from wall-clock timestamps', () => {
    let c = startClock(STOPPED_CLOCK, 1_000);
    expect(elapsedMs(c, 61_000)).toBe(60_000);
    c = pauseClock(c, 61_000);
    expect(c.running).toBe(false);
    expect(elapsedMs(c, 999_999)).toBe(60_000);
    c = startClock(c, 100_000);
    expect(elapsedMs(c, 110_000)).toBe(70_000);
  });

  it('start and pause are idempotent; toggle flips', () => {
    const running = startClock(STOPPED_CLOCK, 0);
    expect(startClock(running, 5_000)).toBe(running);
    expect(pauseClock(STOPPED_CLOCK, 5_000)).toBe(STOPPED_CLOCK);
    expect(toggleClock(running, 5_000).running).toBe(false);
    expect(toggleClock(STOPPED_CLOCK, 5_000).running).toBe(true);
  });

  it('adjusts by minutes and never goes below zero', () => {
    const c = startClock(STOPPED_CLOCK, 0);
    const plus = adjustClock(c, MIN, 30_000);
    expect(elapsedMs(plus, 30_000)).toBe(90_000);
    expect(plus.running).toBe(true);
    expect(elapsedMs(adjustClock(c, -5 * MIN, 30_000), 30_000)).toBe(0);
  });

  it('formats the first and second half TV-style with stoppage time', () => {
    expect(formatClock('1H', 0, 45)).toEqual({ main: '00:00', extra: null });
    expect(formatClock('1H', 23 * MIN + 41_000, 45)).toEqual({ main: '23:41', extra: null });
    expect(formatClock('1H', 45 * MIN, 45)).toEqual({ main: '45:00', extra: null });
    expect(formatClock('1H', 47 * MIN + 13_000, 45)).toEqual({ main: '45:00', extra: '+2:13' });
    expect(formatClock('2H', 0, 45)).toEqual({ main: '45:00', extra: null });
    expect(formatClock('2H', 30 * MIN, 45)).toEqual({ main: '75:00', extra: null });
    expect(formatClock('2H', 46 * MIN + 5_000, 45)).toEqual({ main: '90:00', extra: '+1:05' });
    expect(formatClock('HT', 46 * MIN, 45)).toEqual({ main: 'HT', extra: null });
    expect(formatClock('FT', 0, 45)).toEqual({ main: 'FT', extra: null });
  });

  it('supports short halves (company league)', () => {
    expect(formatClock('2H', 10 * MIN, 25)).toEqual({ main: '35:00', extra: null });
    expect(formatClock('2H', 26 * MIN, 25)).toEqual({ main: '50:00', extra: '+1:00' });
  });

  it('walks the periods and stops at FT', () => {
    expect(nextPeriod('1H')).toBe('HT');
    expect(nextPeriod('HT')).toBe('2H');
    expect(nextPeriod('2H')).toBe('FT');
    expect(nextPeriod('FT')).toBe('FT');
  });

  it('pauses at HT/FT and resets when a new half begins', () => {
    const running = startClock(STOPPED_CLOCK, 0);
    const ht = clockForPeriod(running, '1H', 'HT', 46 * MIN);
    expect(ht.running).toBe(false);
    expect(elapsedMs(ht, 99 * MIN)).toBe(46 * MIN);
    expect(clockForPeriod(ht, 'HT', '2H', 60 * MIN)).toEqual(STOPPED_CLOCK);
    expect(clockForPeriod(running, '1H', '1H', 10 * MIN)).toBe(running);
  });
});
