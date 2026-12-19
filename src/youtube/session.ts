import { watchUrl, YouTubeError, type Privacy, type YouTubeApi } from './api';

/** A broadcast created for one Go Live, with where to send the video. */
export type YouTubeLive = {
  broadcastId: string;
  streamId: string;
  rtmpUrl: string;
  streamKey: string;
  watchUrl: string;
  title: string;
};

/**
 * liveBroadcasts.insert → liveStreams.insert → liveBroadcasts.bind.
 * If anything after the broadcast fails, the half-made broadcast is deleted again.
 */
export async function createYouTubeLive(
  api: YouTubeApi,
  opts: { title: string; privacy: Privacy; now?: Date },
): Promise<YouTubeLive> {
  const broadcast = await api.insertBroadcast({
    title: opts.title,
    privacy: opts.privacy,
    scheduledStartTime: (opts.now ?? new Date()).toISOString(),
  });
  try {
    const stream = await api.insertStream({ title: opts.title });
    await api.bind(broadcast.id, stream.id);
    return {
      broadcastId: broadcast.id,
      streamId: stream.id,
      rtmpUrl: stream.rtmpUrl,
      streamKey: stream.streamKey,
      watchUrl: watchUrl(broadcast.id),
      title: opts.title,
    };
  } catch (e) {
    await api.deleteBroadcast(broadcast.id).catch(() => undefined);
    throw e;
  }
}

const isLive = (s: string | undefined) => s === 'live' || s === 'liveStarting';
const ignorable = (e: unknown) =>
  e instanceof YouTubeError &&
  (e.reason === 'redundantTransition' || e.reason === 'errorStreamInactive');

/**
 * Waits until the broadcast is live. Auto-start normally does it as soon as YouTube sees video;
 * if not, once the stream is `active` we transition to `live` ourselves.
 */
export async function ensureYouTubeLive(
  api: YouTubeApi,
  live: Pick<YouTubeLive, 'broadcastId' | 'streamId'>,
  opts: {
    timeoutMs?: number;
    intervalMs?: number;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
    cancelled?: () => boolean;
  } = {},
): Promise<'live' | 'timeout' | 'cancelled'> {
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const intervalMs = opts.intervalMs ?? 3000;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const start = now();
  while (now() - start < timeoutMs) {
    if (opts.cancelled?.()) return 'cancelled';
    const life = await api.getBroadcastStatus(live.broadcastId);
    if (isLive(life)) return 'live';
    if (life === 'complete' || life === 'revoked') return 'cancelled';
    const stream = await api.getStreamStatus(live.streamId);
    if (stream === 'active' && (life === 'ready' || life === 'testing' || life === 'created')) {
      try {
        await api.transition(live.broadcastId, 'live');
        return 'live';
      } catch (e) {
        if (!ignorable(e)) throw e;
      }
    }
    await sleep(intervalMs);
  }
  return 'timeout';
}

/**
 * Ends the broadcast: `complete` if it went live (the recording stays on the channel), deleted
 * if it never did (so no empty "upcoming" broadcast is left behind).
 */
export async function endYouTubeLive(
  api: YouTubeApi,
  live: Pick<YouTubeLive, 'broadcastId' | 'streamId'>,
): Promise<'completed' | 'deleted'> {
  const life = await api.getBroadcastStatus(live.broadcastId);
  if (life === 'created' || life === 'ready' || life === undefined) {
    await api.deleteBroadcast(live.broadcastId).catch(() => undefined);
    await api.deleteStream(live.streamId).catch(() => undefined);
    return 'deleted';
  }
  if (life !== 'complete' && life !== 'revoked') {
    try {
      await api.transition(live.broadcastId, 'complete');
    } catch (e) {
      if (!(e instanceof YouTubeError && e.reason === 'redundantTransition')) throw e;
    }
  }
  return 'completed';
}

/** Default broadcast title from the scoreboard, e.g. "OTSV FC vs Dưỡng Sinh · 19/12/2026". */
export function defaultBroadcastTitle(home: string, away: string, date = new Date()): string {
  const d = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  return `${home} vs ${away} · ${d}`.slice(0, 100);
}
