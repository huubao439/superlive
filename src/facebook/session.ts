import { t } from '../i18n';
import { FacebookError, isOver, type FacebookApi } from './api';
import { FacebookSignInRequiredError } from './errors';

type WaitOpts = {
  timeoutMs?: number;
  intervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  cancelled?: () => boolean;
};

const isLive = (s: string) => s === 'LIVE' || s === 'LIVE_NOW';

/**
 * After the encoder has connected: publish the video (status=LIVE_NOW) and wait until Facebook
 * reports it LIVE. Publishing is retried, because Facebook refuses it until video has arrived.
 */
export async function ensureFacebookLive(
  api: FacebookApi,
  liveVideoId: string,
  token: string | undefined,
  opts: WaitOpts = {},
): Promise<'live' | 'timeout' | 'cancelled'> {
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const intervalMs = opts.intervalMs ?? 3000;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const start = now();
  let published = false;
  let lastError: unknown = null;
  while (now() - start < timeoutMs) {
    if (opts.cancelled?.()) return 'cancelled';
    const video = await api.getLiveVideo(liveVideoId, token);
    if (video.status === 'LIVE') return 'live';
    if (isOver(video.status)) return 'cancelled';
    // LIVE_NOW: already told to publish; it goes live when Facebook has the video.
    if (isLive(video.status)) published = true;
    else {
      try {
        await api.goLive(liveVideoId, token);
        published = true;
      } catch (e) {
        // Only "no video yet" and passing problems are worth another try.
        if (e instanceof FacebookSignInRequiredError) throw e;
        if (e instanceof FacebookError && (e.code === 10 || e.code === 200)) throw e;
        lastError = e;
      }
    }
    await sleep(intervalMs);
  }
  if (lastError && !published) {
    throw new Error(t('Facebook is not receiving the video yet. Check the connection.'));
  }
  return 'timeout';
}

/**
 * A private preview before kick-off: Facebook puts the event on air by itself at its start time, so
 * only watch for that. Lost connections are ignored; an expired sign-in is reported.
 */
export async function waitForFacebookStart(
  api: FacebookApi,
  liveVideoId: string,
  token: string | undefined,
  opts: Pick<WaitOpts, 'intervalMs' | 'sleep' | 'cancelled'> = {},
): Promise<'live' | 'cancelled'> {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  for (;;) {
    if (opts.cancelled?.()) return 'cancelled';
    try {
      const { status } = await api.getLiveVideo(liveVideoId, token);
      if (status === 'LIVE') return 'live';
      if (isOver(status)) return 'cancelled';
    } catch (e) {
      if (e instanceof FacebookSignInRequiredError) throw e;
    }
    await sleep(opts.intervalMs ?? 10_000);
  }
}

/** Ends the live video if it went live (the video stays on the profile/Page); otherwise leaves it. */
export async function endFacebookLive(
  api: FacebookApi,
  liveVideoId: string,
  token: string | undefined,
): Promise<'completed' | 'notLive'> {
  const video = await api.getLiveVideo(liveVideoId, token);
  if (!isLive(video.status)) return 'notLive';
  await api.endLiveVideo(liveVideoId, token);
  return 'completed';
}
