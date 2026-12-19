import { create } from 'zustand';

import type { FacebookTarget } from '../facebook/api';
import type { Platform } from '../stream/destinations';

/** What the next Go Live streams to, chosen on the platform pages. */
export type LiveTarget =
  | { kind: 'key'; destinationId: string; name: string; platform: Platform }
  | {
      kind: 'youtube';
      broadcastId: string;
      title: string;
      boundStreamId?: string;
      privacy: string;
      scheduledStartTime?: string;
    }
  | {
      kind: 'facebook';
      liveVideoId: string;
      title: string;
      target: FacebookTarget;
      plannedStartTime?: number;
    };

type LiveTargetState = {
  target: LiveTarget | null;
  setTarget: (target: LiveTarget | null) => void;
};

/** Not persisted: after a restart you pick the event again (its stream key is never stored). */
export const useLiveTargetStore = create<LiveTargetState>()((set) => ({
  target: null,
  setTarget: (target) => set({ target }),
}));

export function describeTarget(t: LiveTarget): {
  platform: Platform;
  title: string;
  detail: string;
} {
  switch (t.kind) {
    case 'youtube':
      return { platform: 'youtube', title: t.title, detail: `YouTube event · ${t.privacy}` };
    case 'facebook':
      return {
        platform: 'facebook',
        title: t.title || 'Facebook live video',
        detail: `Facebook · ${t.target.kind === 'page' ? 'Page' : 'profile'}: ${t.target.name}`,
      };
    case 'key':
      return { platform: t.platform, title: t.name, detail: 'Stream key' };
  }
}
