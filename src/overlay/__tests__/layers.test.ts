import { createBanner, createHtml, createScoreboard, createTicker } from '../defaults';
import { buildOverlayLayers, diffLayers } from '../layers';
import type { Overlay } from '../types';

const img = (uri: string, w = 640, h = 108) => ({ uri, w, h });

function library(): Overlay[] {
  const ticker = createTicker();
  const scoreboard = { ...createScoreboard(), visible: true };
  return [ticker, scoreboard];
}

describe('overlay layers', () => {
  it('builds engine layers only for captured images, bottom to top', () => {
    const [ticker, scoreboard] = library() as [Overlay, Overlay];
    const banner = createBanner();
    const layers = buildOverlayLayers(
      [ticker, banner, scoreboard],
      { [scoreboard.id]: img('sb1'), [ticker.id]: img('tk', 2000, 56) },
      'landscape',
    );
    expect(layers.map((l) => l.id)).toEqual([ticker.id, scoreboard.id]);
    expect(layers[0]!.zIndex).toBeLessThan(layers[1]!.zIndex);
    expect(layers[0]?.scroll).toEqual({ speed: 0.08 });
    expect(layers[1]?.scroll).toBeUndefined();
    expect(layers[1]?.visible).toBe(true);
    expect(layers[0]?.visible).toBe(false);
  });

  it('places an HTML overlay at its rendered size', () => {
    const html = { ...createHtml(), width: 960, height: 108, visible: true };
    const [layer] = buildOverlayLayers([html], { [html.id]: img('h', 960, 108) }, 'landscape');
    expect(layer?.w).toBeCloseTo(0.5);
    expect(layer?.h).toBeCloseTo(0.1);
  });

  it('uses the fast image path when only images changed (clock tick)', () => {
    const lib = library();
    const [ticker, scoreboard] = lib as [Overlay, Overlay];
    const a = buildOverlayLayers(
      lib,
      { [scoreboard.id]: img('sb1'), [ticker.id]: img('t') },
      'landscape',
    );
    const b = buildOverlayLayers(
      lib,
      { [scoreboard.id]: img('sb2'), [ticker.id]: img('t') },
      'landscape',
    );
    expect(diffLayers(a, b)).toEqual({
      kind: 'images',
      updates: [{ id: scoreboard.id, uri: 'sb2' }],
    });
    expect(diffLayers(a, a)).toEqual({ kind: 'none' });
  });

  it('needs a full replace when geometry, visibility, order or the layer set changes', () => {
    const lib = library();
    const [ticker, scoreboard] = lib as [Overlay, Overlay];
    const a = buildOverlayLayers(lib, { [scoreboard.id]: img('sb1') }, 'landscape');

    const bigger = buildOverlayLayers(lib, { [scoreboard.id]: img('sb2', 640, 140) }, 'landscape');
    expect(diffLayers(a, bigger).kind).toBe('full');

    const hidden = [ticker, { ...scoreboard, visible: false }];
    expect(
      diffLayers(a, buildOverlayLayers(hidden, { [scoreboard.id]: img('sb1') }, 'landscape')).kind,
    ).toBe('full');

    const more = buildOverlayLayers(
      lib,
      { [scoreboard.id]: img('sb1'), [ticker.id]: img('t') },
      'landscape',
    );
    expect(diffLayers(a, more).kind).toBe('full');

    const reordered = buildOverlayLayers(
      [scoreboard, ticker],
      { [scoreboard.id]: img('sb1'), [ticker.id]: img('t') },
      'landscape',
    );
    expect(diffLayers(more, reordered).kind).toBe('full');
  });
});
