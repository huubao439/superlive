import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { VideoConfig } from '../engine';
import { persistStorage } from '../lib/storage';
import type { Orientation } from '../overlay/geometry';
import { migrateQualityId, type Fps, type QualityId } from '../stream/quality';

type LiveSettingsState = {
  quality: QualityId;
  fps: Fps;
  orientation: Orientation;
  source: VideoConfig['source'];
  /**
   * Where the live screen's clock and score buttons were dragged: top-left corner as fractions of
   * the screen. null = the default place on the left.
   */
  matchPos: { x: number; y: number } | null;
  setQuality: (q: QualityId) => void;
  setFps: (fps: Fps) => void;
  setOrientation: (o: Orientation) => void;
  setSource: (s: VideoConfig['source']) => void;
  setMatchPos: (pos: { x: number; y: number } | null) => void;
};

/** Go Live choices, remembered between sessions. */
export const useLiveSettingsStore = create<LiveSettingsState>()(
  persist(
    (set) => ({
      quality: '720p',
      fps: 30,
      orientation: 'landscape',
      source: 'camera',
      matchPos: null,
      setQuality: (quality) => set({ quality }),
      setFps: (fps) => set({ fps }),
      setOrientation: (orientation) => set({ orientation }),
      setSource: (source) => set({ source }),
      setMatchPos: (matchPos) => set({ matchPos }),
    }),
    {
      name: 'superlive.liveSettings',
      version: 3,
      storage: persistStorage,
      partialize: (s) => ({
        quality: s.quality,
        fps: s.fps,
        orientation: s.orientation,
        source: s.source,
        matchPos: s.matchPos,
      }),
      // v1 stored "720p30"-style ids with the frame rate baked in. v3: the live screen's layout
      // changed (match buttons bottom-left), so a saved spot from before is dropped.
      migrate: (persisted, version) => {
        let p = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) p = { ...p, quality: migrateQualityId(p.quality), fps: 30 };
        if (version < 3) p = { ...p, matchPos: null };
        return p;
      },
    },
  ),
);
