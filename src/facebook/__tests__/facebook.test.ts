import { createFacebookApi, FacebookError, splitStreamUrl } from '../api';
import { endFacebookLive, ensureFacebookLive, waitForFacebookStart } from '../session';
import { fakeFacebook } from '../testing/fakeFacebook';

const token = async () => 'user-token';
const noSleep = async () => undefined;

describe('Facebook Graph client', () => {
  it('reads the user and their Pages with Page tokens', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    await expect(api.getMe()).resolves.toEqual({
      id: 'U1',
      name: 'Coach Minh',
      pictureUrl: 'https://x/me.jpg',
    });
    await expect(api.getPages()).resolves.toEqual([
      { kind: 'page', id: 'P1', name: 'OTSV FC', pictureUrl: undefined, accessToken: 'page-token' },
    ]);
    expect(fb.calls[0]?.params.access_token).toBe('user-token');
  });

  it('creates a live-now video on a Page with the Page token', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'Match', privacy: 'SELF' },
      'page-token',
    );
    expect(v).toMatchObject({ title: 'Match', status: 'LIVE_NOW' });
    expect(v.secureStreamUrl).toMatch(/^rtmps:\/\//);
    const call = fb.calls.at(-1)!;
    expect(call).toMatchObject({ method: 'POST', path: 'P1/live_videos' });
    expect(call.params).toMatchObject({
      status: 'LIVE_NOW',
      access_token: 'page-token',
      title: 'Match',
    });
    // Privacy only applies to profiles.
    expect(call.params.privacy).toBeUndefined();
  });

  it('schedules on the profile with event_params and privacy', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const at = Date.UTC(2026, 11, 20, 10, 0, 0);
    await api.createLiveVideo(
      { kind: 'profile', id: 'U1' },
      { title: 'Later', privacy: 'ALL_FRIENDS', scheduledAt: at },
    );
    expect(fb.calls.at(-1)?.params).toMatchObject({
      status: 'SCHEDULED_UNPUBLISHED',
      event_params: String(at / 1000),
      privacy: '{"value":"ALL_FRIENDS"}',
    });
  });

  it('lists upcoming and live videos', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    await api.createLiveVideo({ kind: 'page', id: 'P1' }, { title: 'One' }, 'page-token');
    await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'Two', scheduledAt: Date.now() + 3_600_000 },
      'page-token',
    );
    fb.videos.get('v1')!.status = 'LIVE';
    const list = await api.listLiveVideos('P1', 'page-token');
    expect(list.map((v) => v.title)).toEqual(['Two', 'One']);
    const asked = fb.calls.filter((c) => c.method === 'GET');
    expect(asked.map((c) => c.params.broadcast_status)).toContain('["SCHEDULED_UNPUBLISHED"]');
  });

  it('never asks for planned_start_time and lists without the cover if that field is unknown', async () => {
    const fb = fakeFacebook({
      failOn: { path: 'GET P1/live_videos', code: 100, message: 'nonexisting field', times: 1 },
    });
    const api = createFacebookApi(token, fb.fetchImpl);
    await expect(api.listLiveVideos('P1', 'page-token')).resolves.toEqual([]);
    const lists = fb.calls.filter((c) => c.path === 'P1/live_videos');
    expect(lists.some((c) => c.params.fields?.includes('planned_start_time'))).toBe(false);
    expect(lists[0]?.params.fields).toContain('video{picture}');
    expect(lists.at(-1)?.params.fields).not.toContain('video{picture}');
  });

  it('explains the follower and account-age rules and expired sign-ins', async () => {
    const followers = fakeFacebook({
      failOn: { path: 'POST U1/live_videos', code: 100, subcode: 1363144 },
    });
    const err = await createFacebookApi(token, followers.fetchImpl)
      .createLiveVideo({ kind: 'profile', id: 'U1' }, { title: 'x' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FacebookError);
    expect((err as Error).message).toContain('100 followers');

    const expired = fakeFacebook({ failOn: { path: 'GET me', code: 190 } });
    await expect(createFacebookApi(token, expired.fetchImpl).getMe()).rejects.toThrow(
      'sign in to Facebook again',
    );
  });

  it('splits the RTMPS URL into server and key', () => {
    expect(splitStreamUrl('rtmps://live-api-s.facebook.com:443/rtmp/FB-123-0?s_bl=1&a=b')).toEqual({
      server: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      key: 'FB-123-0?s_bl=1&a=b',
    });
  });
});

describe('Facebook error texts', () => {
  it('never shows what the Graph API said', async () => {
    const fb = fakeFacebook({
      failOn: { path: 'GET me', code: 12345, message: '(#12345) raw graph text' },
    });
    const e = await createFacebookApi(token, fb.fetchImpl)
      .getMe()
      .catch((x: unknown) => x as Error);
    expect((e as Error).message).toBe('Facebook could not do this (error 12345). Try again.');
  });

  it('explains a lost connection', async () => {
    const offline = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(createFacebookApi(token, offline).getMe()).rejects.toThrow('reach Facebook');
  });
});

describe('Facebook preview until kick-off', () => {
  it('only watches, survives a lost connection, and never publishes', async () => {
    const fb = fakeFacebook({ failOn: { path: 'GET v1', code: 2, times: 1 } });
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'x', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    let polls = 0;
    const result = await waitForFacebookStart(api, v.id, 'pt', {
      sleep: async () => {
        if (++polls === 3) fb.videos.get(v.id)!.status = 'LIVE'; // Facebook, at kick-off
      },
    });
    expect(result).toBe('live');
    expect(fb.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('stops when the event is cancelled', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'x', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    await api.cancelLiveVideo(v.id, 'pt');
    await expect(waitForFacebookStart(api, v.id, 'pt', { sleep: noSleep })).resolves.toBe(
      'cancelled',
    );
  });
});

describe('Facebook going live', () => {
  it('publishes once video arrives and waits for LIVE', async () => {
    const fb = fakeFacebook({ refuseGoLive: 1 });
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'x', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    let polls = 0;
    const result = await ensureFacebookLive(api, v.id, 'pt', {
      sleep: async () => {
        if (++polls === 1) fb.startIngest(v.id);
      },
    });
    expect(result).toBe('live');
    expect(fb.videos.get(v.id)?.status).toBe('LIVE');
    expect(fb.calls.filter((c) => c.params.status === 'LIVE_NOW').length).toBeGreaterThanOrEqual(2);
  });

  it('reports a timeout if no video arrives, and a permission error at once', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'x', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    let t = 0;
    await expect(
      ensureFacebookLive(api, v.id, 'pt', {
        timeoutMs: 9000,
        now: () => t,
        sleep: async (ms) => void (t += ms),
      }),
    ).rejects.toThrow('not receiving');

    const denied = fakeFacebook({
      failOn: { path: 'POST v1', code: 200, message: 'Permissions error' },
    });
    const api2 = createFacebookApi(token, denied.fetchImpl);
    const v2 = await api2.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'x', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    await expect(ensureFacebookLive(api2, v2.id, 'pt', { sleep: noSleep })).rejects.toThrow(
      'missing a Facebook permission',
    );
  });

  it('ends a live video, and leaves one that never went live', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const live = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'a', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    const idle = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'b', scheduledAt: Date.now() + 3_600_000 },
      'pt',
    );
    fb.startIngest(live.id);
    await ensureFacebookLive(api, live.id, 'pt', { sleep: noSleep });
    await expect(endFacebookLive(api, live.id, 'pt')).resolves.toBe('completed');
    expect(fb.videos.get(live.id)?.status).toBe('VOD');
    await expect(endFacebookLive(api, idle.id, 'pt')).resolves.toBe('notLive');
    expect(fb.videos.get(idle.id)?.status).toBe('SCHEDULED_UNPUBLISHED');
  });
});
