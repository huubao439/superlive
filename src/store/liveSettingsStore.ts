import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { VideoConfig } from '../engine';
import { persistStorage } from '../lib/storage';
import type { Orientation } from '../overlay/geometry';
import type { QualityId } from '../stream/quality';

type LiveSettingsState = {
  quality: QualityId;
  orientation: Orientation;
  source: VideoConfig['source'];
  setQuality: (q: QualityId) => void;
  setOrientation: (o: Orientation) => void;
  setSource: (s: VideoConfig['source']) => void;
};

/** Go Live choices, remembered between sessions. */
export const useLiveSettingsStore = create<LiveSettingsState>()(
  persist(
    (set) => ({
      quality: '720p30',
      orientation: 'landscape',
      source: 'camera',
      setQuality: (quality) => set({ quality }),
      setOrientation: (orientation) => set({ orientation }),
      setSource: (source) => set({ source }),
    }),
    {
      name: 'superlive.liveSettings',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({ quality: s.quality, orientation: s.orientation, source: s.source }),
    },
  ),
);
