import {
  createBanner,
  createDefaultLibrary,
  createHtml,
  createWeb,
  DEFAULT_SCOREBOARD_COLORS,
  normalizeUrl,
} from '../../overlay/defaults';
import { migrateOverlays, useOverlayStore } from '../overlayStore';

const names = () => useOverlayStore.getState().overlays.map((o) => o.name);

beforeEach(() => {
  useOverlayStore.setState({ overlays: createDefaultLibrary() });
});

describe('overlay library', () => {
  it('starts with a visible scoreboard and hidden examples', () => {
    const { overlays } = useOverlayStore.getState();
    expect(overlays.filter((o) => o.visible).map((o) => o.kind)).toEqual(['scoreboard']);
    expect(overlays.some((o) => o.kind === 'html')).toBe(true);
  });

  it('adds on top, toggles, hides all', () => {
    const s = useOverlayStore.getState();
    const id = s.add({ ...createHtml(), name: 'Mine' });
    expect(names().at(-1)).toBe('Mine');
    s.toggle(id);
    expect(useOverlayStore.getState().overlays.find((o) => o.id === id)?.visible).toBe(true);
    s.hideAll();
    expect(useOverlayStore.getState().overlays.every((o) => !o.visible)).toBe(true);
  });

  it('moves layers up and down and stops at the ends', () => {
    useOverlayStore.setState({ overlays: [] });
    const s = useOverlayStore.getState();
    const a = s.add({ ...createBanner(), name: 'A' });
    s.add({ ...createBanner(), name: 'B' });
    s.add({ ...createBanner(), name: 'C' });
    s.move(a, 'up');
    expect(names()).toEqual(['B', 'A', 'C']);
    s.move(a, 'up');
    s.move(a, 'up');
    expect(names()).toEqual(['B', 'C', 'A']);
    s.move(a, 'down');
    expect(names()).toEqual(['B', 'A', 'C']);
  });

  it('duplicates as a hidden, slightly offset copy and updates fields', () => {
    const s = useOverlayStore.getState();
    const id = s.add({ ...createBanner(), name: 'Lower', visible: true });
    const copyId = s.duplicate(id)!;
    const copy = useOverlayStore.getState().overlays.find((o) => o.id === copyId)!;
    const orig = useOverlayStore.getState().overlays.find((o) => o.id === id)!;
    expect(copy).toMatchObject({ name: 'Lower (copy)', visible: false, kind: 'banner' });
    expect(copy.layout.x).toBeGreaterThan(orig.layout.x);
    s.update(copyId, { title: 'Half time' });
    s.setLayout(copyId, { scale: 2 });
    const updated = useOverlayStore.getState().overlays.find((o) => o.id === copyId)!;
    expect(updated.kind === 'banner' && updated.title).toBe('Half time');
    expect(updated.layout.scale).toBe(2);
    s.remove(copyId);
    expect(useOverlayStore.getState().overlays.find((o) => o.id === copyId)).toBeUndefined();
  });
});

describe('overlay upgrades and new kinds', () => {
  it('turns v1 scoreboards into the classic design and keeps other overlays', () => {
    const banner = createBanner();
    const oldBoard = { ...createDefaultLibrary().find((o) => o.kind === 'scoreboard')! };
    const v1 = { ...oldBoard, style: 'compact' } as Record<string, unknown>;
    delete v1.colors;
    delete v1.brandLogoUri;
    const { overlays } = migrateOverlays({ overlays: [banner, v1] }, 1);
    expect(overlays[0]).toEqual(banner);
    expect(overlays[1]).toMatchObject({
      kind: 'scoreboard',
      style: 'classic',
      colors: DEFAULT_SCOREBOARD_COLORS,
      brandLogoUri: null,
    });
  });

  it('creates web-page overlays with an https address', () => {
    const web = createWeb('example.com/table');
    expect(web).toMatchObject({
      kind: 'web',
      url: 'https://example.com/table',
      name: 'example.com',
    });
    expect(normalizeUrl(' http://a.b ')).toBe('http://a.b');
  });
});
