import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { FacebookPrivacy, FacebookTarget, FacebookUser } from '../facebook/api';
import { persistStorage } from '../lib/storage';

/** The live video of the stream in progress. No stream key here: that stays in memory. */
export type CurrentFacebookLive = {
  liveVideoId: string;
  target: FacebookTarget;
  title: string;
  permalinkUrl?: string;
  /** starting: waiting for Facebook to go live; live; waiting: not live after the timeout. */
  phase: 'starting' | 'live' | 'waiting' | 'ending';
  message?: string;
};

export type LastFacebookLive = {
  title: string;
  permalinkUrl?: string;
  outcome: 'completed' | 'notLive' | 'error';
  message?: string;
  endedAt: number;
};

/** What we know of a scheduled live video that Facebook's list does not tell. */
export type FacebookEventInfo = { eventId?: string; startsAt: number };

const KEEP_MS = 14 * 24 * 60 * 60_000;

type FacebookState = {
  /** Scheduled live videos made in the app, by live video id. */
  events: Record<string, FacebookEventInfo>;
  rememberEvent: (liveVideoId: string, info: FacebookEventInfo) => void;
  forgetEvent: (liveVideoId: string) => void;
  /** Signed-in user; the token itself is in secure storage. */
  account: FacebookUser | null;
  /** Profile or Page that events are listed for and posted to. */
  target: FacebookTarget | null;
  privacy: FacebookPrivacy;
  current: CurrentFacebookLive | null;
  last: LastFacebookLive | null;
  setAccount: (account: FacebookUser | null) => void;
  setTarget: (target: FacebookTarget | null) => void;
  setPrivacy: (privacy: FacebookPrivacy) => void;
  setCurrent: (current: CurrentFacebookLive | null) => void;
  patchCurrent: (patch: Partial<CurrentFacebookLive>) => void;
  setLast: (last: LastFacebookLive | null) => void;
};

export const useFacebookStore = create<FacebookState>()(
  persist(
    (set) => ({
      events: {},
      rememberEvent: (id, info) =>
        set((s) => ({
          events: {
            // Old ones are dropped, so the list stays short.
            ...Object.fromEntries(
              Object.entries(s.events).filter(([, e]) => e.startsAt > Date.now() - KEEP_MS),
            ),
            [id]: info,
          },
        })),
      forgetEvent: (id) =>
        set((s) => ({
          events: Object.fromEntries(Object.entries(s.events).filter(([k]) => k !== id)),
        })),
      account: null,
      target: null,
      privacy: 'EVERYONE',
      current: null,
      last: null,
      setAccount: (account) => set({ account }),
      setTarget: (target) => set({ target }),
      setPrivacy: (privacy) => set({ privacy }),
      setCurrent: (current) => set({ current }),
      patchCurrent: (patch) =>
        set((s) => (s.current ? { current: { ...s.current, ...patch } } : {})),
      setLast: (last) => set({ last }),
    }),
    {
      name: 'superlive.facebook',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({
        events: s.events,
        account: s.account,
        target: s.target,
        privacy: s.privacy,
        current: s.current,
        last: s.last,
      }),
    },
  ),
);
