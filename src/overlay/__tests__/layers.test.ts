import { createPreset } from '../defaults';
import { buildOverlayLayers, diffLayers } from '../layers';

const img = (uri: string, w = 640, h = 108) => ({ uri, w, h });

describe('overlay layers', () => {
  it('builds engine layers only for captured images, in z order', () => {
    const preset = createPreset('t');
    const layers = buildOverlayLayers(
      preset,
      { scoreboard: img('sb1'), ticker: img('tk', 2000, 56) },
      'landscape',
    );
    expect(layers.map((l) => l.id)).toEqual(['ticker', 'scoreboard']);
    expect(layers[0]?.zIndex).toBeLessThan(layers[1]?.zIndex ?? 0);
    expect(layers[0]?.scroll).toEqual({ speed: preset.ticker.speed });
    expect(layers[1]?.scroll).toBeUndefined();
    expect(layers[1]?.visible).toBe(true);
    expect(layers[0]?.visible).toBe(false);
  });

  it('uses the fast image path when only images changed (clock tick)', () => {
    const preset = createPreset('t');
    const a = buildOverlayLayers(
      preset,
      { scoreboard: img('sb1'), logo: img('lg', 240, 240) },
      'landscape',
    );
    const b = buildOverlayLayers(
      preset,
      { scoreboard: img('sb2'), logo: img('lg', 240, 240) },
      'landscape',
    );
    expect(diffLayers(a, b)).toEqual({
      kind: 'images',
      updates: [{ id: 'scoreboard', uri: 'sb2' }],
    });
    expect(diffLayers(a, a)).toEqual({ kind: 'none' });
  });

  it('needs a full replace when geometry, visibility or the layer set changes', () => {
    const preset = createPreset('t');
    const a = buildOverlayLayers(preset, { scoreboard: img('sb1') }, 'landscape');

    const bigger = buildOverlayLayers(preset, { scoreboard: img('sb2', 640, 140) }, 'landscape');
    expect(diffLayers(a, bigger).kind).toBe('full');

    const hidden = {
      ...preset,
      layout: { ...preset.layout, scoreboard: { ...preset.layout.scoreboard, visible: false } },
    };
    expect(
      diffLayers(a, buildOverlayLayers(hidden, { scoreboard: img('sb1') }, 'landscape')).kind,
    ).toBe('full');

    const more = buildOverlayLayers(
      preset,
      { scoreboard: img('sb1'), logo: img('lg') },
      'landscape',
    );
    expect(diffLayers(a, more).kind).toBe('full');
  });
});
