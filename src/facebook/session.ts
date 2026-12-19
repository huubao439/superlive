import { FacebookError, type FacebookApi } from './api';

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
    if (video.status === 'VOD' || video.status === 'SCHEDULED_CANCELED') return 'cancelled';
    if (!published || !isLive(video.status)) {
      try {
        await api.goLive(liveVideoId, token);
        published = true;
      } catch (e) {
        // Permission and sign-in problems won't fix themselves: report them straight away.
        if (e instanceof FacebookError && (e.code === 190 || e.code === 10 || e.code === 200))
          throw e;
        lastError = e;
      }
    }
    await sleep(intervalMs);
  }
  if (lastError && !published) throw lastError;
  return 'timeout';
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
