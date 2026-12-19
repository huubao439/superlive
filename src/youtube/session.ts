import { watchUrl, YouTubeError, type Privacy, type YouTubeApi, type YouTubeEvent } from './api';

/** An event ready to stream to, with where to send the video. */
export type YouTubeLive = {
  broadcastId: string;
  streamId: string;
  rtmpUrl: string;
  streamKey: string;
  watchUrl: string;
  title: string;
};

/** A new event (broadcast) on the channel. Starts now unless a later start time is given. */
export async function createYouTubeEvent(
  api: YouTubeApi,
  opts: {
    title: string;
    description?: string;
    privacy: Privacy;
    madeForKids?: boolean;
    /** ISO time; omitted = now. */
    scheduledStartTime?: string;
    now?: Date;
  },
): Promise<YouTubeEvent> {
  return api.insertBroadcast({
    title: opts.title,
    description: opts.description,
    privacy: opts.privacy,
    madeForKids: opts.madeForKids,
    scheduledStartTime: opts.scheduledStartTime ?? (opts.now ?? new Date()).toISOString(),
  });
}

/**
 * Gets an event ready to receive video: reuses the stream already bound to it (events created in
 * YouTube Studio have one) or creates a stream and binds it.
 */
export async function prepareYouTubeEvent(
  api: YouTubeApi,
  event: Pick<YouTubeEvent, 'id' | 'title' | 'boundStreamId'>,
): Promise<YouTubeLive> {
  let stream = event.boundStreamId ? await api.getStreamIngest(event.boundStreamId) : null;
  if (!stream) {
    stream = await api.insertStream({ title: event.title });
    await api.bind(event.id, stream.id);
  }
  return {
    broadcastId: event.id,
    streamId: stream.id,
    rtmpUrl: stream.rtmpUrl,
    streamKey: stream.streamKey,
    watchUrl: watchUrl(event.id),
    title: event.title,
  };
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
        // Events made in YouTube Studio may have the monitor stream on: they must pass through
        // `testing` first; the next poll then goes live.
        if (e instanceof YouTubeError && e.reason === 'invalidTransition' && life === 'ready') {
          await api.transition(live.broadcastId, 'testing').catch(() => undefined);
        } else if (!ignorable(e)) throw e;
      }
    }
    await sleep(intervalMs);
  }
  return 'timeout';
}

/**
 * Ends the broadcast: `complete` if it went live (the recording stays on the channel). An event
 * that never went live is left as it is (still upcoming), so it can be used again.
 */
export async function endYouTubeLive(
  api: YouTubeApi,
  live: Pick<YouTubeLive, 'broadcastId' | 'streamId'>,
): Promise<'completed' | 'notLive'> {
  const life = await api.getBroadcastStatus(live.broadcastId);
  if (life === 'created' || life === 'ready' || life === undefined) return 'notLive';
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
