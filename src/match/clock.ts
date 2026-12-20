/**
 * Match clock and period logic, pure functions only (unit-tested).
 *
 * The clock is stored as "accumulated time + start timestamp" rather than a ticking counter, so
 * it stays correct when the app is backgrounded or JS timers are throttled: elapsed time is
 * always recomputed from the wall clock.
 */

export type Period = '1H' | 'HT' | '2H' | 'FT';
export const PERIODS: readonly Period[] = ['1H', 'HT', '2H', 'FT'];

export type ClockState = {
  running: boolean;
  /** Epoch ms when the clock was last started; null while paused. */
  startedAt: number | null;
  /** Time counted before the last start. */
  accumulatedMs: number;
};

export const STOPPED_CLOCK: ClockState = { running: false, startedAt: null, accumulatedMs: 0 };

export function elapsedMs(clock: ClockState, now: number): number {
  const live = clock.running && clock.startedAt !== null ? now - clock.startedAt : 0;
  return Math.max(0, clock.accumulatedMs + live);
}

export function startClock(clock: ClockState, now: number): ClockState {
  if (clock.running) return clock;
  return { running: true, startedAt: now, accumulatedMs: clock.accumulatedMs };
}

export function pauseClock(clock: ClockState, now: number): ClockState {
  if (!clock.running) return clock;
  return { running: false, startedAt: null, accumulatedMs: elapsedMs(clock, now) };
}

export function toggleClock(clock: ClockState, now: number): ClockState {
  return clock.running ? pauseClock(clock, now) : startClock(clock, now);
}

/** Nudges the clock by deltaMs (e.g. ±1 min to fix a late start), never below zero. */
export function adjustClock(clock: ClockState, deltaMs: number, now: number): ClockState {
  const target = Math.max(0, elapsedMs(clock, now) + deltaMs);
  return clock.running
    ? { running: true, startedAt: now, accumulatedMs: target }
    : { running: false, startedAt: null, accumulatedMs: target };
}

export function nextPeriod(period: Period): Period {
  const i = PERIODS.indexOf(period);
  return PERIODS[Math.min(i + 1, PERIODS.length - 1)] ?? 'FT';
}

/**
 * What the clock does when the period changes:
 * - HT / FT: the clock pauses (and keeps its time).
 * - entering 1H or 2H from another period: the clock resets to the start of that half, paused,
 *   so the operator starts it on the referee's whistle.
 */
export function clockForPeriod(
  clock: ClockState,
  from: Period,
  to: Period,
  now: number,
): ClockState {
  if (to === 'HT' || to === 'FT') return pauseClock(clock, now);
  if (to !== from) return STOPPED_CLOCK;
  return clock;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** mm:ss with minutes allowed past 99 (e.g. "45:00", "105:12"). */
export function formatMmSs(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export type ClockDisplay = {
  /** Main clock text, e.g. "23:41", "45:00", "HT". */
  main: string;
  /** Stoppage time beyond the half, e.g. "+2:13"; null within regulation. */
  extra: string | null;
};

/** A clock reading for design previews (pickers, thumbnails). */
export const CLOCK_PREVIEW: ClockDisplay = { main: '25:04', extra: null };

/**
 * TV-style clock. The first half counts 00:00→45:00 and the second 45:00→90:00 (for 45-minute
 * halves). Past the end of a half the main clock freezes at the half's end and stoppage time
 * counts separately: "45:00 +2:13". `setAtMs` (the clock was set by hand, e.g. to 25:00) replaces
 * the half's starting time; `elapsed` then counts from that moment.
 */
export function formatClock(
  period: Period,
  elapsed: number,
  halfLengthMin: number,
  setAtMs: number | null = null,
): ClockDisplay {
  if (period === 'HT' || period === 'FT') return { main: period, extra: null };
  const halfMs = halfLengthMin * 60_000;
  const baseMs = setAtMs ?? (period === '2H' ? halfMs : 0);
  const endMs = period === '2H' ? 2 * halfMs : halfMs;
  const total = baseMs + elapsed;
  if (total <= endMs || baseMs > endMs) return { main: formatMmSs(total), extra: null };
  const over = Math.floor((total - endMs) / 1000);
  return {
    main: formatMmSs(endMs),
    extra: `+${Math.floor(over / 60)}:${pad2(over % 60)}`,
  };
}

/** "25:00", "25", "105:30" → ms; null when it is not a time (seconds must be 0–59). */
export function parseMmSs(text: string): number | null {
  const m = /^\s*(\d{1,3})(?::(\d{1,2}))?\s*$/.exec(text);
  if (!m) return null;
  const min = Number(m[1]);
  const sec = m[2] === undefined ? 0 : Number(m[2]);
  if (sec > 59) return null;
  return (min * 60 + sec) * 1000;
}
