import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '../lib/id';
import { persistStorage } from '../lib/storage';
import { createDefaultLibrary, DEFAULT_SCOREBOARD_COLORS } from '../overlay/defaults';
import type { LayerLayout, Overlay, OverlayGroup, OverlayPatch } from '../overlay/types';

/**
 * The overlay library. Groups ("overlays" in the app) are shown or hidden live as one; the
 * item actions (update, setLayout, setVisible, remove, duplicate, move) take an item id, which is
 * unique across the library, and act on it inside its group.
 */
type OverlayState = {
  /** Bottom to top. */
  groups: OverlayGroup[];

  /** Adds a group on top and returns its id. */
  addGroup: (group: OverlayGroup) => string;
  renameGroup: (groupId: string, name: string) => void;
  toggleGroup: (groupId: string) => void;
  setGroupVisible: (groupId: string, visible: boolean) => void;
  /** Takes every overlay off air (e.g. "clean feed"). */
  hideAll: () => void;
  removeGroup: (groupId: string) => void;
  /** Deletes several overlays (with everything in them) at once. */
  removeGroups: (groupIds: string[]) => void;
  duplicateGroup: (groupId: string) => string | null;
  /** Moves a group one step up (towards the top) or down in the stack. */
  moveGroup: (groupId: string, direction: 'up' | 'down') => void;

  /** Adds an item on top of a group's items and returns its id. */
  addItem: (groupId: string, item: Overlay) => string;
  update: (itemId: string, patch: OverlayPatch) => void;
  setLayout: (itemId: string, patch: Partial<LayerLayout>) => void;
  /** Shows or hides an item inside its overlay. */
  setVisible: (itemId: string, visible: boolean) => void;
  remove: (itemId: string) => void;
  /** Deletes several items at once (from whichever overlays hold them). */
  removeItems: (itemIds: string[]) => void;
  /** Copies an item into the same group (slightly offset) and returns the copy's id. */
  duplicate: (itemId: string) => string | null;
  /** Moves an item one step up or down inside its group. */
  move: (itemId: string, direction: 'up' | 'down') => void;
};

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const offset = (o: Overlay): Overlay => ({
  ...o,
  layout: {
    ...o.layout,
    x: Math.min(0.9, o.layout.x + 0.03),
    y: Math.min(0.9, o.layout.y + 0.03),
  },
});

const swap = <T>(list: T[], i: number, direction: 'up' | 'down'): T[] | null => {
  const j = direction === 'up' ? i + 1 : i - 1;
  if (i < 0 || j < 0 || j >= list.length) return null;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
};

export const useOverlayStore = create<OverlayState>()(
  persist(
    (set, get) => {
      const patchGroup = (groupId: string, fn: (g: OverlayGroup) => OverlayGroup) =>
        set((s) => ({
          groups: s.groups.map((g) => (g.id === groupId ? { ...fn(g), updatedAt: Date.now() } : g)),
        }));
      /** Applies fn to the group holding the item (fn gets the item's index). */
      const patchItemGroup = (
        itemId: string,
        fn: (items: Overlay[], index: number) => Overlay[] | null,
      ) =>
        set((s) => {
          let changed = false;
          const groups = s.groups.map((g) => {
            const i = g.items.findIndex((o) => o.id === itemId);
            if (i < 0) return g;
            const items = fn(g.items, i);
            if (!items) return g;
            changed = true;
            return { ...g, items, updatedAt: Date.now() };
          });
          return changed ? { groups } : s;
        });
      const patchItem = (itemId: string, fn: (o: Overlay) => Overlay) =>
        patchItemGroup(itemId, (items, i) =>
          items.map((o, k) => (k === i ? { ...fn(o), updatedAt: Date.now() } : o)),
        );

      return {
        groups: createDefaultLibrary(),

        addGroup: (group) => {
          set((s) => ({ groups: [...s.groups, group] }));
          return group.id;
        },
        renameGroup: (groupId, name) => patchGroup(groupId, (g) => ({ ...g, name })),
        toggleGroup: (groupId) => patchGroup(groupId, (g) => ({ ...g, visible: !g.visible })),
        setGroupVisible: (groupId, visible) => patchGroup(groupId, (g) => ({ ...g, visible })),
        hideAll: () =>
          set((s) => ({ groups: s.groups.map((g) => (g.visible ? { ...g, visible: false } : g)) })),
        removeGroup: (groupId) =>
          set((s) => ({ groups: s.groups.filter((g) => g.id !== groupId) })),
        removeGroups: (groupIds) => {
          const drop = new Set(groupIds);
          set((s) => ({ groups: s.groups.filter((g) => !drop.has(g.id)) }));
        },
        duplicateGroup: (groupId) => {
          const src = get().groups.find((g) => g.id === groupId);
          if (!src) return null;
          const copy: OverlayGroup = {
            id: newId(),
            name: `${src.name} (copy)`,
            visible: false,
            items: clone(src.items).map((o) => ({ ...o, id: newId(), updatedAt: Date.now() })),
            updatedAt: Date.now(),
          };
          set((s) => ({ groups: [...s.groups, copy] }));
          return copy.id;
        },
        moveGroup: (groupId, direction) =>
          set((s) => {
            const next = swap(
              s.groups,
              s.groups.findIndex((g) => g.id === groupId),
              direction,
            );
            return next ? { groups: next } : s;
          }),

        addItem: (groupId, item) => {
          patchGroup(groupId, (g) => ({ ...g, items: [...g.items, item] }));
          return item.id;
        },
        update: (itemId, patch) => patchItem(itemId, (o) => ({ ...o, ...patch }) as Overlay),
        setLayout: (itemId, patch) =>
          patchItem(itemId, (o) => ({ ...o, layout: { ...o.layout, ...patch } })),
        setVisible: (itemId, visible) => patchItem(itemId, (o) => ({ ...o, visible })),
        remove: (itemId) => patchItemGroup(itemId, (items) => items.filter((o) => o.id !== itemId)),
        removeItems: (itemIds) => {
          const drop = new Set(itemIds);
          set((s) => ({
            groups: s.groups.map((g) =>
              g.items.some((o) => drop.has(o.id))
                ? { ...g, items: g.items.filter((o) => !drop.has(o.id)), updatedAt: Date.now() }
                : g,
            ),
          }));
        },
        duplicate: (itemId) => {
          let copyId: string | null = null;
          patchItemGroup(itemId, (items, i) => {
            const src = items[i]!;
            const copy = offset({
              ...clone(src),
              id: newId(),
              name: `${src.name} (copy)`,
              updatedAt: Date.now(),
            });
            copyId = copy.id;
            return [...items, copy];
          });
          return copyId;
        },
        move: (itemId, direction) =>
          patchItemGroup(itemId, (items, i) => swap(items, i, direction)),
      };
    },
    {
      name: 'superlive.overlays',
      version: 3,
      storage: persistStorage,
      partialize: (s) => ({ groups: s.groups }),
      migrate: (persisted, version) => migrateOverlays(persisted, version),
    },
  ),
);

/** The group with this id. */
export const useOverlayGroup = (groupId: string | undefined) =>
  useOverlayStore((s) => s.groups.find((g) => g.id === groupId));

/** The item with this id, wherever it lives. */
export const useOverlay = (itemId: string | undefined) =>
  useOverlayStore((s) => findItem(s.groups, itemId)?.item);

export function findItem(
  groups: OverlayGroup[],
  itemId: string | undefined,
): { group: OverlayGroup; item: Overlay } | undefined {
  for (const group of groups) {
    const item = group.items.find((o) => o.id === itemId);
    if (item) return { group, item };
  }
  return undefined;
}

/** Every item in the library, bottom to top. */
export const allItems = (groups: OverlayGroup[]): Overlay[] => groups.flatMap((g) => g.items);

/**
 * v1: scoreboards had no colours or brand logo, so they become the classic design.
 * v2: a flat list of overlays, each shown on its own; each becomes an overlay (group) of one
 * item with the same name and on-air state.
 */
export function migrateOverlays(persisted: unknown, version: number): { groups: OverlayGroup[] } {
  if (version >= 3) {
    const groups = (persisted as { groups?: OverlayGroup[] } | null)?.groups ?? [];
    return { groups: groups.length ? groups : createDefaultLibrary() };
  }
  const items = ((persisted as { overlays?: Overlay[] } | null)?.overlays ?? []).map((o) => {
    if (version >= 2 || o.kind !== 'scoreboard') return o;
    const old = o as Partial<Overlay> & { kind: 'scoreboard' };
    return {
      ...o,
      style: 'classic',
      colors: { ...DEFAULT_SCOREBOARD_COLORS },
      brandLogoUri: null,
      ...('colors' in old && old.colors ? { colors: old.colors } : {}),
    } as Overlay;
  });
  if (!items.length) return { groups: createDefaultLibrary() };
  return {
    groups: items.map((o) => ({
      id: newId(),
      name: o.name,
      visible: o.visible,
      items: [{ ...o, visible: true }],
      updatedAt: o.updatedAt,
    })),
  };
}
