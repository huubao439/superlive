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
  setQuality: (q: QualityId) => void;
  setFps: (fps: Fps) => void;
  setOrientation: (o: Orientation) => void;
  setSource: (s: VideoConfig['source']) => void;
};

/** Go Live choices, remembered between sessions. */
export const useLiveSettingsStore = create<LiveSettingsState>()(
  persist(
    (set) => ({
      quality: '720p',
      fps: 30,
      orientation: 'landscape',
      source: 'camera',
      setQuality: (quality) => set({ quality }),
      setFps: (fps) => set({ fps }),
      setOrientation: (orientation) => set({ orientation }),
      setSource: (source) => set({ source }),
    }),
    {
      name: 'superlive.liveSettings',
      version: 2,
      storage: persistStorage,
      partialize: (s) => ({
        quality: s.quality,
        fps: s.fps,
        orientation: s.orientation,
        source: s.source,
      }),
      // v1 stored "720p30"-style ids with the frame rate baked in.
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) return { ...p, quality: migrateQualityId(p.quality), fps: 30 };
        return p;
      },
    },
  ),
);
