import {
  ADAPTIVE_RECOVER_TICKS,
  adaptiveFloorKbps,
  adaptiveStep,
  initialAdaptiveState,
  reconnectDelayMs,
  RECONNECT_WINDOW_MS,
  type AdaptiveState,
} from '../../../modules/superlive-engine/src/policy';
import type { StreamStatsEvent } from '../../engine';
import { bitrateWarning, deviceWarnings } from '../reliability';

describe('reconnect policy', () => {
  it('backs off 1, 2, 4, 8 s then every 10 s', () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(reconnectDelayMs)).toEqual([
      1000, 2000, 4000, 8000, 10000, 10000, 10000,
    ]);
  });

  it('fits about nine attempts into the 60 s window', () => {
    let t = 0;
    let attempts = 0;
    while (t + reconnectDelayMs(attempts + 1) <= RECONNECT_WINDOW_MS) {
      attempts += 1;
      t += reconnectDelayMs(attempts);
    }
    expect(attempts).toBeGreaterThanOrEqual(7);
    expect(attempts).toBeLessThanOrEqual(10);
  });
});

describe('adaptive bitrate', () => {
  it('drops on congestion, never below the floor', () => {
    let s = initialAdaptiveState(2500);
    s = adaptiveStep(s, true, 2000);
    expect(s.targetKbps).toBe(1750); // 70% of 2500 is lower than 90% of 2000
    s = adaptiveStep(s, true, 600);
    expect(s.targetKbps).toBe(540); // 90% of what got through
    for (let i = 0; i < 10; i++) s = adaptiveStep(s, true, 0);
    expect(s.targetKbps).toBe(adaptiveFloorKbps(2500));
    expect(adaptiveFloorKbps(2500)).toBe(500);
    expect(adaptiveFloorKbps(1200)).toBe(300);
  });

  it('recovers by 10% of the preset after enough clear seconds, capped at the preset', () => {
    let s: AdaptiveState = { targetKbps: 1000, maxKbps: 2500, goodTicks: 0 };
    for (let i = 0; i < ADAPTIVE_RECOVER_TICKS - 1; i++) s = adaptiveStep(s, false, 1000);
    expect(s.targetKbps).toBe(1000);
    s = adaptiveStep(s, false, 1000);
    expect(s.targetKbps).toBe(1250);
    for (let i = 0; i < ADAPTIVE_RECOVER_TICKS * 20; i++) s = adaptiveStep(s, false, s.targetKbps);
    expect(s.targetKbps).toBe(2500);
  });

  it('congestion resets the recovery count', () => {
    let s: AdaptiveState = { targetKbps: 1000, maxKbps: 2500, goodTicks: 4 };
    s = adaptiveStep(s, true, 1000);
    expect(s.goodTicks).toBe(0);
  });
});

describe('device warnings', () => {
  it('is empty when unknown or fine', () => {
    expect(deviceWarnings(null)).toEqual([]);
    expect(deviceWarnings({ thermal: 'fair', batteryLevel: 0.8, charging: false })).toEqual([]);
    expect(deviceWarnings({ thermal: 'nominal', batteryLevel: null, charging: false })).toEqual([]);
  });

  it('warns on heat, worst first', () => {
    const w = deviceWarnings({ thermal: 'serious', batteryLevel: 0.05, charging: false });
    expect(w.map((x) => [x.id, x.level])).toEqual([
      ['battery', 'danger'],
      ['thermal', 'warn'],
    ]);
    expect(
      deviceWarnings({ thermal: 'critical', batteryLevel: 1, charging: true })[0],
    ).toMatchObject({ id: 'thermal', level: 'danger' });
  });

  it('ignores low battery while charging', () => {
    expect(deviceWarnings({ thermal: 'nominal', batteryLevel: 0.15, charging: true })).toEqual([]);
    expect(
      deviceWarnings({ thermal: 'nominal', batteryLevel: 0.15, charging: false })[0]?.text,
    ).toBe('Battery 15%: connect a power bank.');
  });

  it('flags a bitrate lowered below 80% of the preset', () => {
    const stats = (target: number): StreamStatsEvent => ({
      bitrateKbps: target,
      targetBitrateKbps: target,
      fps: 30,
      droppedFrames: 0,
      durationSec: 10,
    });
    expect(bitrateWarning(null, 2500)).toBeNull();
    expect(bitrateWarning(stats(2100), 2500)).toBeNull();
    expect(bitrateWarning(stats(1000), 2500)?.text).toContain('1000 kbps');
  });
});
