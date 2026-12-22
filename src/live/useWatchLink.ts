import { useFacebookStore } from '../store/facebookStore';
import type { LiveTarget } from '../store/liveTargetStore';

/**
 * The link viewers can open, for the Share buttons. YouTube has one as soon as the event exists;
 * a Facebook link opens for viewers only once the live video is published. Null for stream keys.
 */
export function useWatchLink(target: LiveTarget | null): string | null {
  const fb = useFacebookStore((s) => s.current);
  if (target?.kind === 'youtube') return `https://youtu.be/${target.broadcastId}`;
  if (target?.kind === 'facebook' && fb?.liveVideoId === target.liveVideoId && fb.phase === 'live')
    return fb.permalinkUrl ?? null;
  return null;
}
