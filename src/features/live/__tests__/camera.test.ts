import { levelFromRms } from '../../../../modules/superlive-engine/src/web/audioMeter';
import { framePoint } from '../framePoint';

describe('tap to focus: screen point → video frame', () => {
  it('maps a 16:9 frame letterboxed in a wider screen (bars left and right)', () => {
    const view = { w: 844, h: 390 }; // frame is 693 x 390, 75.5 px bars
    expect(framePoint(view, 16 / 9, 422, 195)).toEqual({ x: 0.5, y: 0.5 });
    const p = framePoint(view, 16 / 9, 75.5 + 693 * 0.25, 390 * 0.75)!;
    expect(p.x).toBeCloseTo(0.25, 3);
    expect(p.y).toBeCloseTo(0.75, 3);
    expect(framePoint(view, 16 / 9, 30, 195)).toBeNull(); // on the bar
  });

  it('maps a portrait frame with bars at the top and bottom', () => {
    const view = { w: 390, h: 844 }; // 9:16 frame is 390 x 693.3
    const top = (844 - 390 * (16 / 9)) / 2;
    const p = framePoint(view, 9 / 16, 195, top + 693.33 / 2)!;
    expect(p.x).toBeCloseTo(0.5, 3);
    expect(p.y).toBeCloseTo(0.5, 2);
    expect(framePoint(view, 9 / 16, 195, 10)).toBeNull();
  });

  it('ignores an unmeasured view', () => {
    expect(framePoint({ w: 0, h: 0 }, 16 / 9, 1, 1)).toBeNull();
  });
});

describe('mic level', () => {
  it('maps -50 dB … 0 dB to 0 … 1', () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(1)).toBe(1);
    expect(levelFromRms(10 ** (-25 / 20))).toBeCloseTo(0.5, 5);
    expect(levelFromRms(10 ** (-70 / 20))).toBe(0);
  });
});
