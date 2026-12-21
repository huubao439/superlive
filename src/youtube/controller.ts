import { engine } from '../engine';
import { useYouTubeStore } from '../store/youtubeStore';
import { createYouTubeApi, type Channel, type YouTubeEvent } from './api';
import { endYouTubeLive, ensureYouTubeLive, prepareYouTubeEvent } from './session';
import { getAccessToken, revokeAndClear } from './tokens';
import { t } from '../i18n';

/**
 * App-level YouTube operations: glue between the API, the engine and the YouTube store.
 * The ingest key of the current broadcast is kept in memory only (for "retry on the same
 * broadcast" after a failure), never persisted.
 */
export const youtubeApi = createYouTubeApi(getAccessToken);

let ingest: { rtmpUrl: string; streamKey: string } | null = null;
let generation = 0;

const store = () => useYouTubeStore.getState();

/** Starts streaming to an event (broadcast) on the signed-in channel. */
export async function startYouTubeEvent(
  event: Pick<YouTubeEvent, 'id' | 'title' | 'boundStreamId'>,
): Promise<void> {
  const open = store().current;
  if (open && open.broadcastId !== event.id) {
    throw new Error(
      t(
        'Another YouTube broadcast from an earlier stream is still open. End it from the Live screen first.',
      ),
    );
  }
  const live = await prepareYouTubeEvent(youtubeApi, event);
  ingest = { rtmpUrl: live.rtmpUrl, streamKey: live.streamKey };
  store().setCurrent({
    broadcastId: live.broadcastId,
    streamId: live.streamId,
    watchUrl: live.watchUrl,
    title: live.title,
    phase: 'starting',
  });
  try {
    await engine.startStream(live.rtmpUrl, live.streamKey);
  } catch (e) {
    // Could not even connect: nothing went live, the event stays upcoming.
    store().setCurrent(null);
    ingest = null;
    throw e;
  }
  void superviseGoLive();
}

/** After a failed stream: reconnect to the same broadcast (same watch link). */
export async function retryYouTubeStream(): Promise<void> {
  const current = store().current;
  if (!current) return;
  if (!ingest) {
    // After a restart the key is gone from memory: ask YouTube again for the same stream.
    const live = await prepareYouTubeEvent(youtubeApi, {
      id: current.broadcastId,
      title: current.title,
      boundStreamId: current.streamId,
    });
    ingest = { rtmpUrl: live.rtmpUrl, streamKey: live.streamKey };
  }
  store().patchCurrent({ phase: 'starting', message: undefined });
  await engine.startStream(ingest.rtmpUrl, ingest.streamKey);
  void superviseGoLive();
}

export function canRetryYouTubeStream(): boolean {
  // The key is fetched again when it is not in memory (after a restart).
  return store().current !== null;
}

/** Ends the current broadcast (if it went live) and remembers its link. */
export async function endYouTubeBroadcast(): Promise<void> {
  const current = store().current;
  if (!current) return;
  generation += 1; // stops a running supervisor
  store().patchCurrent({ phase: 'ending' });
  try {
    const outcome = await endYouTubeLive(youtubeApi, current);
    store().setLast({
      watchUrl: current.watchUrl,
      title: current.title,
      outcome,
      endedAt: Date.now(),
    });
  } catch (e) {
    store().setLast({
      watchUrl: current.watchUrl,
      title: current.title,
      outcome: 'error',
      message: t('Could not end the broadcast: {reason}. End it in YouTube Studio.', {
        reason: e instanceof Error ? e.message : String(e),
      }),
      endedAt: Date.now(),
    });
  }
  store().setCurrent(null);
  ingest = null;
}

/** Watches the broadcast go live (auto-start, or our own transition). */
async function superviseGoLive(): Promise<void> {
  const gen = ++generation;
  const current = store().current;
  if (!current) return;
  try {
    const result = await ensureYouTubeLive(youtubeApi, current, {
      cancelled: () => gen !== generation || !store().current,
    });
    if (gen !== generation) return;
    if (result === 'live') store().patchCurrent({ phase: 'live', message: undefined });
    else if (result === 'timeout') {
      store().patchCurrent({
        phase: 'waiting',
        message: t(
          "YouTube hasn't started the broadcast yet. The video is being sent; check YouTube Studio.",
        ),
      });
    }
  } catch (e) {
    if (gen !== generation) return;
    store().patchCurrent({
      phase: 'waiting',
      message: e instanceof Error ? e.message : String(e),
    });
  }
}

/** Reads the signed-in channel into the store. */
export async function loadYouTubeAccount(): Promise<Channel> {
  const channel = await youtubeApi.getMyChannel();
  if (!channel) {
    throw new Error(
      t(
        'This Google account has no YouTube channel. Create one at youtube.com, then sign in again.',
      ),
    );
  }
  store().setAccount(channel);
  return channel;
}

export async function signOutYouTube(): Promise<void> {
  await revokeAndClear();
  store().setAccount(null);
}
