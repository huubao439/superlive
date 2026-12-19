import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '../lib/id';
import { persistStorage } from '../lib/storage';
import { createDefaultLibrary, DEFAULT_SCOREBOARD_COLORS } from '../overlay/defaults';
import type { LayerLayout, Overlay, OverlayPatch } from '../overlay/types';

type OverlayState = {
  /** Bottom to top. */
  overlays: Overlay[];
  /** Adds an overlay on top and returns its id. */
  add: (overlay: Overlay) => string;
  update: (id: string, patch: OverlayPatch) => void;
  setLayout: (id: string, patch: Partial<LayerLayout>) => void;
  setVisible: (id: string, visible: boolean) => void;
  toggle: (id: string) => void;
  /** Hides every overlay (e.g. "clean feed"). */
  hideAll: () => void;
  remove: (id: string) => void;
  duplicate: (id: string) => string | null;
  /** Moves one step up (towards the top) or down in the stack. */
  move: (id: string, direction: 'up' | 'down') => void;
};

export const useOverlayStore = create<OverlayState>()(
  persist(
    (set, get) => {
      const patchOne = (id: string, fn: (o: Overlay) => Overlay) =>
        set((s) => ({
          overlays: s.overlays.map((o) => (o.id === id ? { ...fn(o), updatedAt: Date.now() } : o)),
        }));

      return {
        overlays: createDefaultLibrary(),

        add: (overlay) => {
          set((s) => ({ overlays: [...s.overlays, overlay] }));
          return overlay.id;
        },
        update: (id, patch) => patchOne(id, (o) => ({ ...o, ...patch }) as Overlay),
        setLayout: (id, patch) =>
          patchOne(id, (o) => ({ ...o, layout: { ...o.layout, ...patch } })),
        setVisible: (id, visible) => patchOne(id, (o) => ({ ...o, visible })),
        toggle: (id) => patchOne(id, (o) => ({ ...o, visible: !o.visible })),
        hideAll: () =>
          set((s) => ({
            overlays: s.overlays.map((o) => (o.visible ? { ...o, visible: false } : o)),
          })),
        remove: (id) => set((s) => ({ overlays: s.overlays.filter((o) => o.id !== id) })),
        duplicate: (id) => {
          const src = get().overlays.find((o) => o.id === id);
          if (!src) return null;
          const copy = {
            ...(JSON.parse(JSON.stringify(src)) as Overlay),
            id: newId(),
            name: `${src.name} (copy)`,
            visible: false,
            updatedAt: Date.now(),
          };
          copy.layout = {
            ...copy.layout,
            x: Math.min(0.9, copy.layout.x + 0.03),
            y: Math.min(0.9, copy.layout.y + 0.03),
          };
          set((s) => ({ overlays: [...s.overlays, copy] }));
          return copy.id;
        },
        move: (id, direction) =>
          set((s) => {
            const i = s.overlays.findIndex((o) => o.id === id);
            const j = direction === 'up' ? i + 1 : i - 1;
            if (i < 0 || j < 0 || j >= s.overlays.length) return s;
            const overlays = [...s.overlays];
            [overlays[i], overlays[j]] = [overlays[j]!, overlays[i]!];
            return { overlays };
          }),
      };
    },
    {
      name: 'superlive.overlays',
      version: 2,
      storage: persistStorage,
      partialize: (s) => ({ overlays: s.overlays }),
      migrate: (persisted, version) => migrateOverlays(persisted, version),
    },
  ),
);

export const useOverlay = (id: string | undefined) =>
  useOverlayStore((s) => s.overlays.find((o) => o.id === id));

/** v1 scoreboards had no colours or brand logo: they become the classic design. */
export function migrateOverlays(persisted: unknown, version: number): { overlays: Overlay[] } {
  const overlays = ((persisted as { overlays?: Overlay[] } | null)?.overlays ?? []).map((o) => {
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
  return { overlays: overlays.length ? overlays : createDefaultLibrary() };
}
