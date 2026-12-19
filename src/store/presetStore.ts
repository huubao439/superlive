import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '../lib/id';
import { persistStorage } from '../lib/storage';
import { createDemoPreset, createPreset } from '../overlay/defaults';
import type {
  BannerConfig,
  LayerId,
  LayerLayout,
  LogoConfig,
  OverlayPreset,
  PosterConfig,
  ScoreboardConfig,
  Team,
  TickerConfig,
} from '../overlay/types';

type PresetState = {
  presets: OverlayPreset[];
  activeId: string;
  createPreset: (name: string) => void;
  duplicatePreset: (id: string) => void;
  renamePreset: (id: string, name: string) => void;
  /** Deletes a preset; the last remaining one cannot be deleted. */
  deletePreset: (id: string) => void;
  selectPreset: (id: string) => void;
  updateScoreboard: (patch: Partial<Omit<ScoreboardConfig, 'home' | 'away'>>) => void;
  updateTeam: (side: 'home' | 'away', patch: Partial<Team>) => void;
  updateLogo: (patch: Partial<LogoConfig>) => void;
  updateBanner: (patch: Partial<BannerConfig>) => void;
  updateTicker: (patch: Partial<TickerConfig>) => void;
  updatePoster: (patch: Partial<PosterConfig>) => void;
  setLayout: (id: LayerId, patch: Partial<LayerLayout>) => void;
};

const demo = createDemoPreset();

export const usePresetStore = create<PresetState>()(
  persist(
    (set, get) => {
      /** Applies an immutable update to the active preset. */
      const updateActive = (fn: (p: OverlayPreset) => OverlayPreset) =>
        set((s) => ({
          presets: s.presets.map((p) =>
            p.id === s.activeId ? { ...fn(p), updatedAt: Date.now() } : p,
          ),
        }));

      return {
        presets: [demo],
        activeId: demo.id,

        createPreset: (name) => {
          const p = createPreset(name);
          set((s) => ({ presets: [...s.presets, p], activeId: p.id }));
        },
        duplicatePreset: (id) => {
          const src = get().presets.find((p) => p.id === id);
          if (!src) return;
          const copy: OverlayPreset = {
            ...(JSON.parse(JSON.stringify(src)) as OverlayPreset),
            id: newId(),
            name: `${src.name} (copy)`,
            updatedAt: Date.now(),
          };
          set((s) => ({ presets: [...s.presets, copy], activeId: copy.id }));
        },
        renamePreset: (id, name) =>
          set((s) => ({ presets: s.presets.map((p) => (p.id === id ? { ...p, name } : p)) })),
        deletePreset: (id) =>
          set((s) => {
            if (s.presets.length <= 1) return s;
            const presets = s.presets.filter((p) => p.id !== id);
            const activeId = s.activeId === id ? (presets[0]?.id ?? '') : s.activeId;
            return { presets, activeId };
          }),
        selectPreset: (id) => set({ activeId: id }),

        updateScoreboard: (patch) =>
          updateActive((p) => ({ ...p, scoreboard: { ...p.scoreboard, ...patch } })),
        updateTeam: (side, patch) =>
          updateActive((p) => ({
            ...p,
            scoreboard: { ...p.scoreboard, [side]: { ...p.scoreboard[side], ...patch } },
          })),
        updateLogo: (patch) => updateActive((p) => ({ ...p, logo: { ...p.logo, ...patch } })),
        updateBanner: (patch) => updateActive((p) => ({ ...p, banner: { ...p.banner, ...patch } })),
        updateTicker: (patch) => updateActive((p) => ({ ...p, ticker: { ...p.ticker, ...patch } })),
        updatePoster: (patch) => updateActive((p) => ({ ...p, poster: { ...p.poster, ...patch } })),
        setLayout: (id, patch) =>
          updateActive((p) => ({
            ...p,
            layout: { ...p.layout, [id]: { ...p.layout[id], ...patch } },
          })),
      };
    },
    {
      name: 'superlive.presets',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({ presets: s.presets, activeId: s.activeId }),
    },
  ),
);

/** The preset being edited / streamed. Falls back to the first one if activeId is stale. */
export function selectActivePreset(s: PresetState): OverlayPreset {
  const p = s.presets.find((x) => x.id === s.activeId) ?? s.presets[0];
  if (!p) throw new Error('No overlay presets');
  return p;
}

export const useActivePreset = () => usePresetStore(selectActivePreset);
