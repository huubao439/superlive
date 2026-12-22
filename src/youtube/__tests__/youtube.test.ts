import { createYouTubeApi, sortEvents, YouTubeError } from '../api';
import {
  createYouTubeEvent,
  defaultBroadcastTitle,
  endYouTubeLive,
  ensureYouTubeLive,
  prepareYouTubeEvent,
} from '../session';
import { fakeYouTube } from '../testing/fakeYouTube';

const token = async () => 'tok';
const noSleep = async () => undefined;

/** Create an event and get it ready to stream (what Create Event + Go live do). */
async function createYouTubeLive(
  api: ReturnType<typeof createYouTubeApi>,
  opts: { title: string; privacy: 'public' | 'unlisted' | 'private'; now?: Date },
) {
  const event = await createYouTubeEvent(api, opts);
  return prepareYouTubeEvent(api, event);
}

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
    const err = await createYouTubeLive(api, { title: 'x', privacy: 'public' }).catch(
      (e: unknown) => e,
    );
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
  it('lists events newest first and reuses a bound stream', async () => {
    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    const later = await createYouTubeEvent(api, {
      title: 'Later',
      privacy: 'public',
      scheduledStartTime: '2026-12-20T10:00:00.000Z',
    });
    const soon = await createYouTubeEvent(api, {
      title: 'Soon',
      privacy: 'unlisted',
      scheduledStartTime: '2026-12-19T10:00:00.000Z',
    });
    const events = await api.listEvents();
    expect(events.map((e) => e.title)).toEqual(['Later', 'Soon']);
    expect(events[1]).toMatchObject({ id: soon.id, privacy: 'unlisted', lifeCycleStatus: 'ready' });

    const first = await prepareYouTubeEvent(api, later);
    const again = await prepareYouTubeEvent(api, (await api.getEvent(later.id))!);
    expect(again.streamId).toBe(first.streamId);
    expect(again.streamKey).toBe(first.streamKey);
    expect(yt.calls.filter((c) => c.method === 'POST' && c.path === 'liveStreams')).toHaveLength(1);
  });

  it('keeps an ended event in the list, newest first, with a live one on top', async () => {
    const ev = (
      id: string,
      life: 'complete' | 'ready' | 'live',
      times: { publishedAt?: string; actualStartTime?: string },
    ) => ({
      id,
      title: id,
      description: '',
      privacy: 'private' as const,
      lifeCycleStatus: life,
      ...times,
    });
    const sorted = sortEvents([
      ev('old-ended', 'complete', { actualStartTime: '2026-12-01T10:00:00Z' }),
      ev('upcoming', 'ready', { publishedAt: '2026-12-10T10:00:00Z' }),
      ev('just-ended', 'complete', { actualStartTime: '2026-12-21T18:00:00Z' }),
      ev('live-now', 'live', { actualStartTime: '2026-12-05T10:00:00Z' }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(['live-now', 'just-ended', 'upcoming', 'old-ended']);

    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    await createYouTubeEvent(api, { title: 'Done', privacy: 'public' });
    yt.broadcasts.get([...yt.broadcasts.keys()][0]!)!.life = 'complete';
    const listed = await api.listEvents();
    expect(listed.map((e) => [e.title, e.lifeCycleStatus])).toEqual([['Done', 'complete']]);
    expect(yt.calls.some((c) => c.query.broadcastStatus === 'completed')).toBe(true);
  });

  it('sends description, made-for-kids and the scheduled time', async () => {
    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    await createYouTubeEvent(api, {
      title: 'Cup final',
      description: 'Live from the pitch',
      privacy: 'public',
      madeForKids: true,
      scheduledStartTime: '2026-12-24T18:00:00.000Z',
    });
    expect(yt.calls[0]?.body).toMatchObject({
      snippet: {
        title: 'Cup final',
        description: 'Live from the pitch',
        scheduledStartTime: '2026-12-24T18:00:00.000Z',
      },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: true },
    });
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

  it('passes through testing when the event has a monitor stream', async () => {
    const yt = fakeYouTube({ autoStart: false, monitorStream: true });
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    yt.startIngest(live.streamId);
    await expect(ensureYouTubeLive(api, live, { sleep: noSleep })).resolves.toBe('live');
    const statuses = yt.calls
      .filter((c) => c.path === 'liveBroadcasts/transition')
      .map((c) => c.query.broadcastStatus);
    expect(statuses).toEqual(['live', 'testing', 'live']);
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

  it('leaves an event that never went live, so it can be used again', async () => {
    const yt = fakeYouTube();
    const api = createYouTubeApi(token, yt.fetchImpl);
    const live = await createYouTubeLive(api, { title: 'x', privacy: 'public' });
    await expect(endYouTubeLive(api, live)).resolves.toBe('notLive');
    expect(yt.broadcasts.get(live.broadcastId)?.life).toBe('ready');
    expect(yt.calls.some((c) => c.method === 'DELETE')).toBe(false);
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
