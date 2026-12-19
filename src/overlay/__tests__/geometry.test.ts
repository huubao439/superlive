import {
  anchorPosition,
  clampPosition,
  clampScale,
  layerRect,
  SAFE_MARGIN,
  snapPosition,
} from '../geometry';

describe('overlay geometry', () => {
  it('converts natural 1080p pixels and scale into frame fractions', () => {
    const r = layerRect(
      { x: 0.1, y: 0.2, scale: 1.5, visible: true },
      { w: 640, h: 108 },
      'landscape',
    );
    expect(r.x).toBe(0.1);
    expect(r.w).toBeCloseTo((640 * 1.5) / 1920);
    expect(r.h).toBeCloseTo((108 * 1.5) / 1080);
    const p = layerRect({ x: 0, y: 0, scale: 1, visible: true }, { w: 540, h: 96 }, 'portrait');
    expect(p.w).toBeCloseTo(0.5);
    expect(p.h).toBeCloseTo(0.05);
  });

  it('uses widthFrac for the ticker box', () => {
    const r = layerRect(
      { x: 0, y: 0.9, scale: 1, visible: true, widthFrac: 0.8 },
      { w: 3000, h: 54 },
      'landscape',
    );
    expect(r.w).toBe(0.8);
    expect(r.h).toBeCloseTo(0.05);
  });

  it('keeps layers inside the frame', () => {
    expect(clampPosition(-0.2, 1.5, 0.3, 0.1)).toEqual({ x: 0, y: 0.9 });
    expect(clampPosition(0.4, 0.4, 2, 2)).toEqual({ x: 0, y: 0 });
  });

  it('snaps to the safe area edges and the centre', () => {
    const s = snapPosition(SAFE_MARGIN + 0.01, 0.3, 0.2, 0.1);
    expect(s.x).toBeCloseTo(SAFE_MARGIN);
    expect(s.guidesX).toEqual([SAFE_MARGIN]);
    expect(s.guidesY).toEqual([]);

    const c = snapPosition(0.405, 0.442, 0.2, 0.1);
    expect(c.x).toBeCloseTo(0.4);
    expect(c.y).toBeCloseTo(0.45);
    expect(c.guidesX).toEqual([0.5]);
    expect(c.guidesY).toEqual([0.5]);

    const r = snapPosition(1 - SAFE_MARGIN - 0.2 + 0.012, 0.6, 0.2, 0.1);
    expect(r.x).toBeCloseTo(1 - SAFE_MARGIN - 0.2);
  });

  it('does not snap when far from any guide', () => {
    expect(snapPosition(0.2, 0.3, 0.1, 0.1)).toEqual({ x: 0.2, y: 0.3, guidesX: [], guidesY: [] });
  });

  it('places anchors inside the safe area', () => {
    expect(anchorPosition('tl', 0.2, 0.1)).toEqual({ x: SAFE_MARGIN, y: SAFE_MARGIN });
    const br = anchorPosition('br', 0.2, 0.1);
    expect(br.x).toBeCloseTo(0.75);
    expect(br.y).toBeCloseTo(0.85);
    const c = anchorPosition('center', 0.2, 0.1);
    expect(c.x).toBeCloseTo(0.4);
    expect(c.y).toBeCloseTo(0.45);
  });

  it('clamps scale', () => {
    expect(clampScale(0.01)).toBe(0.2);
    expect(clampScale(10)).toBe(4);
    expect(clampScale(1.3)).toBe(1.3);
  });
});
