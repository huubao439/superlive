import type { CurrentFacebookLive } from '../store/facebookStore';
import type { LiveTarget } from '../store/liveTargetStore';
import type { CurrentBroadcast } from '../store/youtubeStore';

/**
 * The live that was cut short (app closed or crashed while streaming), if any: what the app saved
 * when it went live, or else the platform broadcast that is still open. A saved YouTube / Facebook
 * live counts only while its broadcast is still open (ended elsewhere = nothing to resume).
 */
export function interruptedLive(opts: {
  streaming: boolean;
  saved: LiveTarget | null;
  youtube: CurrentBroadcast | null;
  facebook: CurrentFacebookLive | null;
}): LiveTarget | null {
  const { streaming, saved, youtube, facebook } = opts;
  if (streaming) return null;
  if (saved?.kind === 'key') return saved;
  if (saved?.kind === 'youtube' && youtube?.broadcastId === saved.broadcastId) return saved;
  if (saved?.kind === 'facebook' && facebook?.liveVideoId === saved.liveVideoId) return saved;
  if (youtube) {
    return {
      kind: 'youtube',
      broadcastId: youtube.broadcastId,
      title: youtube.title,
      boundStreamId: youtube.streamId,
      privacy: '',
    };
  }
  if (facebook) {
    return {
      kind: 'facebook',
      liveVideoId: facebook.liveVideoId,
      title: facebook.title,
      target: facebook.target,
    };
  }
  return null;
}
