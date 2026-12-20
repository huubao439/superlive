import { createBanner, createGroup, createHtml, createScoreboard, createTicker } from '../defaults';
import { buildOverlayLayers, diffLayers, scoreOnAir, type LayerImages } from '../layers';
import type { Overlay } from '../types';

/** Old-style flat list: each item in its own overlay, on air when the item says visible. */
const build = (items: Overlay[], images: LayerImages) =>
  buildOverlayLayers(
    items.map((o) => ({ ...createGroup(o.name, [{ ...o, visible: true }]), visible: o.visible })),
    images,
    'landscape',
  );

const img = (uri: string, w = 640, h = 108) => ({ uri, w, h });

function library(): Overlay[] {
  const ticker = { ...createTicker(), visible: false };
  const scoreboard = { ...createScoreboard(), visible: true };
  return [ticker, scoreboard];
}

describe('overlay layers', () => {
  it('builds engine layers only for captured images, bottom to top', () => {
    const [ticker, scoreboard] = library() as [Overlay, Overlay];
    const banner = { ...createBanner(), visible: false };
    const layers = build([ticker, banner, scoreboard], {
      [scoreboard.id]: img('sb1'),
      [ticker.id]: img('tk', 2000, 56),
    });
    expect(layers.map((l) => l.id)).toEqual([ticker.id, scoreboard.id]);
    expect(layers[0]!.zIndex).toBeLessThan(layers[1]!.zIndex);
    expect(layers[0]?.scroll).toEqual({ speed: 0.08 });
    expect(layers[1]?.scroll).toBeUndefined();
    expect(layers[1]?.visible).toBe(true);
    expect(layers[0]?.visible).toBe(false);
  });

  it('places an HTML overlay at its rendered size', () => {
    const html = { ...createHtml(), width: 960, height: 108, visible: true };
    const [layer] = build([html], { [html.id]: img('h', 960, 108) });
    expect(layer?.w).toBeCloseTo(0.5);
    expect(layer?.h).toBeCloseTo(0.1);
  });

  it('uses the fast image path when only images changed (clock tick)', () => {
    const lib = library();
    const [ticker, scoreboard] = lib as [Overlay, Overlay];
    const a = build(lib, { [scoreboard.id]: img('sb1'), [ticker.id]: img('t') });
    const b = build(lib, { [scoreboard.id]: img('sb2'), [ticker.id]: img('t') });
    expect(diffLayers(a, b)).toEqual({
      kind: 'images',
      updates: [{ id: scoreboard.id, uri: 'sb2' }],
    });
    expect(diffLayers(a, a)).toEqual({ kind: 'none' });
  });

  it('needs a full replace when geometry, visibility, order or the layer set changes', () => {
    const lib = library();
    const [ticker, scoreboard] = lib as [Overlay, Overlay];
    const a = build(lib, { [scoreboard.id]: img('sb1') });

    const bigger = build(lib, { [scoreboard.id]: img('sb2', 640, 140) });
    expect(diffLayers(a, bigger).kind).toBe('full');

    const hidden = [ticker, { ...scoreboard, visible: false }];
    expect(diffLayers(a, build(hidden, { [scoreboard.id]: img('sb1') })).kind).toBe('full');

    const more = build(lib, { [scoreboard.id]: img('sb1'), [ticker.id]: img('t') });
    expect(diffLayers(a, more).kind).toBe('full');

    const reordered = build([scoreboard, ticker], {
      [scoreboard.id]: img('sb1'),
      [ticker.id]: img('t'),
    });
    expect(diffLayers(more, reordered).kind).toBe('full');
  });

  it('puts every item of an overlay on and off air together', () => {
    const sb = createScoreboard();
    const logo = { ...createBanner(), name: 'Logo' };
    const hiddenItem = { ...createTicker(), visible: false };
    const group = createGroup('Match graphics', [sb, logo, hiddenItem]);
    const images = { [sb.id]: img('sb'), [logo.id]: img('l'), [hiddenItem.id]: img('t') };
    const off = buildOverlayLayers([group], images, 'landscape');
    expect(off.map((l) => l.visible)).toEqual([false, false, false]);
    const on = buildOverlayLayers([{ ...group, visible: true }], images, 'landscape');
    // An item hidden inside the overlay stays off even while the overlay is on air.
    expect(on.map((l) => [l.id, l.visible])).toEqual([
      [sb.id, true],
      [logo.id, true],
      [hiddenItem.id, false],
    ]);
    expect(on.map((l) => l.zIndex)).toEqual([1, 2, 3]);
  });
});

describe('scoreOnAir', () => {
  it('is true only while a shown scoreboard or score HTML is in an on-air overlay', () => {
    const sb = createScoreboard();
    const banner = createBanner();
    const html = { ...createHtml(), html: '<b>{{homeScore}} - {{awayScore}}</b>' };
    const plain = { ...createHtml(), html: '<b>{{tournament}}</b>' };
    expect(scoreOnAir([createGroup('A', [sb])])).toBe(false);
    expect(scoreOnAir([{ ...createGroup('A', [sb]), visible: true }])).toBe(true);
    expect(scoreOnAir([{ ...createGroup('A', [{ ...sb, visible: false }]), visible: true }])).toBe(
      false,
    );
    expect(scoreOnAir([{ ...createGroup('B', [banner, plain]), visible: true }])).toBe(false);
    expect(scoreOnAir([{ ...createGroup('C', [banner, html]), visible: true }])).toBe(true);
  });
});
