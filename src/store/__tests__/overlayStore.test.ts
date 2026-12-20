import {
  createBanner,
  createDefaultLibrary,
  createGroup,
  createHtml,
  createScoreboard,
  createWeb,
  DEFAULT_SCOREBOARD_COLORS,
  normalizeUrl,
} from '../../overlay/defaults';
import { allItems, findItem, migrateOverlays, useOverlayStore } from '../overlayStore';

const state = () => useOverlayStore.getState();
const groupNames = () => state().groups.map((g) => g.name);
const itemNames = (groupId: string) =>
  state()
    .groups.find((g) => g.id === groupId)!
    .items.map((o) => o.name);

beforeEach(() => {
  useOverlayStore.setState({ groups: createDefaultLibrary() });
});

describe('overlay library (groups)', () => {
  it('starts with an on-air scoreboard overlay and hidden examples', () => {
    const { groups } = state();
    const onAir = groups.filter((g) => g.visible);
    expect(onAir.map((g) => g.name)).toEqual(['Scoreboard']);
    expect(onAir[0]!.items.map((o) => o.kind)).toEqual(['scoreboard']);
    expect(allItems(groups).some((o) => o.kind === 'html')).toBe(true);
    // Items show inside their overlay by default; the overlay decides what is on air.
    expect(allItems(groups).every((o) => o.visible)).toBe(true);
  });

  it('adds overlays on top, toggles them as one, hides all', () => {
    const s = state();
    const id = s.addGroup(createGroup('Mine', [createScoreboard(), createBanner()]));
    expect(groupNames().at(-1)).toBe('Mine');
    s.toggleGroup(id);
    expect(state().groups.find((g) => g.id === id)?.visible).toBe(true);
    s.hideAll();
    expect(state().groups.every((g) => !g.visible)).toBe(true);
  });

  it('adds several items to one overlay and edits them by item id', () => {
    const s = state();
    const gid = s.addGroup(createGroup('Match graphics'));
    const sb = s.addItem(gid, { ...createScoreboard(), name: 'Board' });
    const logo = s.addItem(gid, { ...createBanner(), name: 'Logo' });
    expect(itemNames(gid)).toEqual(['Board', 'Logo']);
    s.setLayout(logo, { x: 0.8, scale: 0.5 });
    s.update(logo, { title: 'Sponsor' });
    s.setVisible(sb, false);
    const found = findItem(state().groups, logo)!;
    expect(found.group.id).toBe(gid);
    expect(found.item.layout).toMatchObject({ x: 0.8, scale: 0.5 });
    expect(found.item.kind === 'banner' && found.item.title).toBe('Sponsor');
    expect(findItem(state().groups, sb)!.item.visible).toBe(false);
    // Other overlays are untouched.
    expect(
      state()
        .groups.filter((g) => g.id !== gid)
        .every((g) => g.items.length === 1),
    ).toBe(true);
  });

  it('reorders items inside their overlay and stops at the ends', () => {
    const s = state();
    const gid = s.addGroup(createGroup('G'));
    const a = s.addItem(gid, { ...createBanner(), name: 'A' });
    s.addItem(gid, { ...createBanner(), name: 'B' });
    s.addItem(gid, { ...createBanner(), name: 'C' });
    s.move(a, 'up');
    expect(itemNames(gid)).toEqual(['B', 'A', 'C']);
    s.move(a, 'up');
    s.move(a, 'up');
    expect(itemNames(gid)).toEqual(['B', 'C', 'A']);
    s.move(a, 'down');
    expect(itemNames(gid)).toEqual(['B', 'A', 'C']);
  });

  it('duplicates an item inside its overlay, slightly offset, and removes it', () => {
    const s = state();
    const gid = s.addGroup(createGroup('G'));
    const id = s.addItem(gid, { ...createBanner(), name: 'Lower' });
    const copyId = s.duplicate(id)!;
    const copy = findItem(state().groups, copyId)!;
    expect(copy.group.id).toBe(gid);
    expect(copy.item.name).toBe('Lower (copy)');
    expect(copy.item.layout.x).toBeGreaterThan(findItem(state().groups, id)!.item.layout.x);
    s.remove(copyId);
    expect(findItem(state().groups, copyId)).toBeUndefined();
    expect(itemNames(gid)).toEqual(['Lower']);
  });

  it('renames, duplicates (off air, new item ids), moves and deletes overlays', () => {
    const s = state();
    const gid = s.addGroup({ ...createGroup('G', [createBanner(), createScoreboard()]) });
    s.toggleGroup(gid);
    s.renameGroup(gid, 'Half time');
    const copyId = s.duplicateGroup(gid)!;
    const orig = state().groups.find((g) => g.id === gid)!;
    const copy = state().groups.find((g) => g.id === copyId)!;
    expect(copy).toMatchObject({ name: 'Half time (copy)', visible: false });
    expect(copy.items.map((o) => o.kind)).toEqual(orig.items.map((o) => o.kind));
    expect(copy.items.some((o) => orig.items.some((p) => p.id === o.id))).toBe(false);
    s.moveGroup(copyId, 'down');
    expect(groupNames().slice(-2)).toEqual(['Half time (copy)', 'Half time']);
    s.removeGroup(gid);
    expect(state().groups.some((g) => g.id === gid)).toBe(false);
  });

  it('deletes several overlays, or several items, at once', () => {
    const s = state();
    const a = createBanner();
    const b = createScoreboard();
    const c = createHtml();
    const g1 = s.addGroup(createGroup('One', [a, b, c]));
    const g2 = s.addGroup(createGroup('Two'));
    const g3 = s.addGroup(createGroup('Three'));
    s.removeItems([a.id, c.id]);
    expect(itemNames(g1)).toEqual([b.name]);
    s.removeGroups([g2, g3]);
    expect(groupNames()).not.toContain('Two');
    expect(groupNames()).not.toContain('Three');
    expect(groupNames()).toContain('One');
  });
});

describe('overlay upgrades and new kinds', () => {
  it('turns each v2 overlay into an overlay of one item, keeping name and on-air state', () => {
    const banner = { ...createBanner(), name: 'Lower', visible: false };
    const board = { ...createScoreboard(), name: 'Board', visible: true };
    const { groups } = migrateOverlays({ overlays: [banner, board] }, 2);
    expect(groups.map((g) => [g.name, g.visible, g.items.length])).toEqual([
      ['Lower', false, 1],
      ['Board', true, 1],
    ]);
    // The item keeps its id (captures are keyed by it) and shows inside its overlay.
    expect(groups[1]!.items[0]).toMatchObject({ id: board.id, visible: true, kind: 'scoreboard' });
  });

  it('turns v1 scoreboards into the classic design on the way', () => {
    const banner = createBanner();
    const v1 = { ...createScoreboard(), style: 'compact' } as Record<string, unknown>;
    delete v1.colors;
    delete v1.brandLogoUri;
    const { groups } = migrateOverlays({ overlays: [banner, v1] }, 1);
    expect(groups[0]!.items[0]).toEqual({ ...banner, visible: true });
    expect(groups[1]!.items[0]).toMatchObject({
      kind: 'scoreboard',
      style: 'classic',
      colors: DEFAULT_SCOREBOARD_COLORS,
      brandLogoUri: null,
    });
  });

  it('keeps v3 libraries and refills an empty one', () => {
    const lib = [createGroup('Only', [createHtml()])];
    expect(migrateOverlays({ groups: lib }, 3).groups).toBe(lib);
    expect(migrateOverlays({ groups: [] }, 3).groups.length).toBeGreaterThan(0);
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
