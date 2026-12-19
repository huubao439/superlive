import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '../lib/storage';
import type { Channel, Privacy } from '../youtube/api';

/** The broadcast of the stream in progress. No stream key here: that stays in memory. */
export type CurrentBroadcast = {
  broadcastId: string;
  streamId: string;
  watchUrl: string;
  title: string;
  /** starting: waiting for YouTube to go live; live; waiting: not live after the timeout. */
  phase: 'starting' | 'live' | 'waiting' | 'ending';
  message?: string;
};

export type LastBroadcast = {
  watchUrl: string;
  title: string;
  outcome: 'completed' | 'deleted' | 'error';
  message?: string;
  endedAt: number;
};

type YouTubeState = {
  /** Signed-in channel; the tokens themselves are in secure storage. */
  account: Channel | null;
  privacy: Privacy;
  current: CurrentBroadcast | null;
  last: LastBroadcast | null;
  setAccount: (account: Channel | null) => void;
  setPrivacy: (privacy: Privacy) => void;
  setCurrent: (current: CurrentBroadcast | null) => void;
  patchCurrent: (patch: Partial<CurrentBroadcast>) => void;
  setLast: (last: LastBroadcast | null) => void;
};

export const useYouTubeStore = create<YouTubeState>()(
  persist(
    (set) => ({
      account: null,
      privacy: 'unlisted',
      current: null,
      last: null,
      setAccount: (account) => set({ account }),
      setPrivacy: (privacy) => set({ privacy }),
      setCurrent: (current) => set({ current }),
      patchCurrent: (patch) =>
        set((s) => (s.current ? { current: { ...s.current, ...patch } } : {})),
      setLast: (last) => set({ last }),
    }),
    {
      name: 'superlive.youtube',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({
        account: s.account,
        privacy: s.privacy,
        current: s.current,
        last: s.last,
      }),
    },
  ),
);

/** Destination id for "my signed-in YouTube channel" (a new broadcast per Go Live). */
export const YOUTUBE_ACCOUNT_DESTINATION = 'youtube-account';
