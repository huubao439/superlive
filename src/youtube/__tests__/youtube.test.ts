import { createYouTubeApi, YouTubeError } from '../api';
import {
  createYouTubeLive,
  defaultBroadcastTitle,
  endYouTubeLive,
  ensureYouTubeLive,
} from '../session';
import { fakeYouTube } from '../testing/fakeYouTube';

const token = async () => 'tok';
const noSleep = async () => undefined;

describe('YouTube API client', () => {
  it('reads the signed-in channel with the bearer token', async () => {
    const yt = fakeYouTube();
    const seen: string[] = [];
    const api = createYouTubeApi(token, (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(String((init?.headers as Record<string, string>).Authorization));
      return yt.fetchImpl(input, init);
    }) as typeof fetch);
    await expect(api.getMyChannel()).resolves.toEqual({
      id: 'UC1',
      title: 'OTSV TV',
      thumbnailUrl: 'https://x/t.jpg',
    });
    expect(seen).toEqual(['Bearer tok']);
    expect(yt.calls[0]?.query).toEqual({ part: 'snippet', mine: 'true' });
  });

  it('turns liveStreamingNotEnabled into plain language', async () => {
    const yt = fakeYouTube({
      failOn: { path: 'POST liveBroadcasts', status: 403, reason: 'liveStreamingNotEnabled' },
    });
    const api = createYouTubeApi(token, yt.fetchImpl);
    const err = await createYouTubeLive(api, { title: 'x', privacy: 'public' }).catch((e) => e);
    expect(err).toBeInstanceOf(YouTubeError);
    expect((err as YouTubeError).reason).toBe('liveStreamingNotEnabled');
    expect((err as Error).message).toContain('youtube.com/features');
  });

  it('explains an expired sign-in (401)', async () => {
    const yt = fakeYouTube({ failOn: { path: 'GET channels', status: 401, reason: 'authError' } });
    const api = createYouTubeApi(token, yt.fetchImpl);
    await expect(api.getMyChannel()).rejects.toThrow('Sign in again');
  });
});

describe('creating a broadcast', () => {
  it('inserts broadcast + stream, binds them and prefers RTMPS', async () => {
    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, {
      title: 'OTSV FC vs Dưỡng Sinh',
      privacy: 'unlisted',
      now: new Date('2026-12-19T08:00:00Z'),
    });
    expect(live).toMatchObject({
      rtmpUrl: 'rtmps://a.rtmps.youtube.com/live2',
      streamKey: `key-${live.streamId}`,
      watchUrl: `https://youtu.be/${live.broadcastId}`,
    });
    expect(yt.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST liveBroadcasts',
      'POST liveStreams',
      'POST liveBroadcasts/bind',
    ]);
    expect(yt.calls[0]?.body).toEqual({
      snippet: { title: 'OTSV FC vs Dưỡng Sinh', scheduledStartTime: '2026-12-19T08:00:00.000Z' },
      status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false },
      contentDetails: {
        enableAutoStart: true,
        enableAutoStop: false,
        enableDvr: true,
        latencyPreference: 'low',
        monitorStream: { enableMonitorStream: false },
      },
    });
    expect(yt.calls[1]?.body).toMatchObject({
      cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' },
    });
    expect(yt.calls[2]?.query).toMatchObject({ id: live.broadcastId, streamId: live.streamId });
  });

  it('deletes the broadcast again if the stream cannot be created', async () => {
    const yt = fakeYouTube({
      failOn: { path: 'POST liveStreams', status: 403, reason: 'userRequestsExceedRateLimit' },
    });
    const api = createYouTubeApi(token, yt.fetchImpl);
    await expect(createYouTubeLive(api, { title: 'x', privacy: 'public' })).rejects.toThrow(
      'API limit',
    );
    expect(yt.calls.at(-1)).toMatchObject({ method: 'DELETE', path: 'liveBroadcasts' });
    expect(yt.broadcasts.size).toBe(0);
  });
});

describe('going live', () => {
  it('waits for auto-start without transitioning', async () => {
    const yt = fakeYouTube({ autoStart: true });
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    let polls = 0;
    const result = await ensureYouTubeLive(api, live, {
      sleep: async () => {
        if (++polls === 2) yt.startIngest(live.streamId);
      },
    });
    expect(result).toBe('live');
    expect(yt.calls.some((c) => c.path === 'liveBroadcasts/transition')).toBe(false);
  });

  it('transitions to live itself once the stream is active', async () => {
    const yt = fakeYouTube({ autoStart: false });
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    yt.startIngest(live.streamId);
    await expect(ensureYouTubeLive(api, live, { sleep: noSleep })).resolves.toBe('live');
    const t = yt.calls.find((c) => c.path === 'liveBroadcasts/transition');
    expect(t?.query).toMatchObject({ id: live.broadcastId, broadcastStatus: 'live' });
    expect(yt.broadcasts.get(live.broadcastId)?.life).toBe('live');
  });

  it('gives up after the timeout when no video arrives', async () => {
    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    let t = 0;
    const result = await ensureYouTubeLive(api, live, {
      timeoutMs: 10_000,
      intervalMs: 3000,
      now: () => t,
      sleep: async (ms) => {
        t += ms;
      },
    });
    expect(result).toBe('timeout');
  });
});

describe('ending', () => {
  it('completes a broadcast that went live', async () => {
    const yt = fakeYouTube({ autoStart: true });
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    yt.startIngest(live.streamId);
    await expect(endYouTubeLive(api, live)).resolves.toBe('completed');
    expect(yt.broadcasts.get(live.broadcastId)?.life).toBe('complete');
  });

  it('deletes a broadcast that never went live', async () => {
    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    await expect(endYouTubeLive(api, live)).resolves.toBe('deleted');
    expect(yt.broadcasts.size).toBe(0);
    expect(yt.streams.size).toBe(0);
  });

  it('treats an already-complete broadcast as done', async () => {
    const yt = fakeYouTube({ autoStart: true });
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    yt.startIngest(live.streamId);
    await endYouTubeLive(api, live);
    await expect(endYouTubeLive(api, live)).resolves.toBe('completed');
  });
});

it('builds a default title from the teams and date', () => {
  expect(defaultBroadcastTitle('OTSV FC', 'Dưỡng Sinh', new Date(2026, 11, 19))).toBe(
    'OTSV FC vs Dưỡng Sinh · 19/12/2026',
  );
});
