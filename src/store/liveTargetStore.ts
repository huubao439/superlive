import { create } from 'zustand';

import type { FacebookPrivacy, FacebookTarget } from '../facebook/api';
import type { Platform } from '../stream/destinations';
import { t } from '../i18n';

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
      /** A scheduled event: GO LIVE offers "Start now" or "Wait for kick-off". */
      scheduled?: boolean;
      /** "Go live now": the live video is made at GO LIVE (liveVideoId is empty until then). */
      now?: { title: string; description?: string; privacy?: FacebookPrivacy };
    };
export type FacebookLiveTarget = Extract<LiveTarget, { kind: 'facebook' }>;

type LiveTargetState = {
  target: LiveTarget | null;
  setTarget: (target: LiveTarget | null) => void;
};

/** Not persisted: after a restart you pick the event again (its stream key is never stored). */
export const useLiveTargetStore = create<LiveTargetState>()((set) => ({
  target: null,
  setTarget: (target) => set({ target }),
}));

export function describeTarget(target: LiveTarget): {
  platform: Platform;
  title: string;
  detail: string;
} {
  switch (target.kind) {
    case 'youtube':
      return {
        platform: 'youtube',
        title: target.title,
        detail: t('YouTube event · {privacy}', { privacy: target.privacy }),
      };
    case 'facebook':
      return {
        platform: 'facebook',
        title: target.title || t('Facebook live video'),
        detail:
          target.target.kind === 'page'
            ? t('Facebook · Page: {name}', { name: target.target.name })
            : t('Facebook · profile: {name}', { name: target.target.name }),
      };
    case 'key':
      return { platform: target.platform, title: target.name, detail: t('Stream key') };
  }
}
