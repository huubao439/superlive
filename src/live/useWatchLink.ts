import { eventUrl } from '../facebook/match';
import { useFacebookStore } from '../store/facebookStore';
import type { LiveTarget } from '../store/liveTargetStore';

/**
 * The link viewers can open, for the Share buttons. YouTube has one as soon as the event exists;
 * a Facebook live video opens for viewers only once it is published, but a scheduled one can have
 * a public event to share before that. Null for stream keys.
 */
export function useWatchLink(target: LiveTarget | null): string | null {
  const fb = useFacebookStore((s) => s.current);
  const eventId = useFacebookStore((s) =>
    target?.kind === 'facebook' ? s.events[target.liveVideoId]?.eventId : undefined,
  );
  if (target?.kind === 'youtube') return `https://youtu.be/${target.broadcastId}`;
  if (target?.kind !== 'facebook') return null;
  const live = fb?.liveVideoId === target.liveVideoId && fb.phase === 'live';
  if (live && fb.permalinkUrl) return fb.permalinkUrl;
  return eventId ? eventUrl(eventId) : null;
}
