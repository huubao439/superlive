import { createFacebookApi, FacebookError, splitStreamUrl } from '../api';
import { endFacebookLive, ensureFacebookLive } from '../session';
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

  it('creates an unpublished live video on a Page with the Page token', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo(
      { kind: 'page', id: 'P1' },
      { title: 'Match', privacy: 'SELF' },
      'page-token',
    );
    expect(v).toMatchObject({ title: 'Match', status: 'UNPUBLISHED' });
    expect(v.secureStreamUrl).toMatch(/^rtmps:\/\//);
    const call = fb.calls.at(-1)!;
    expect(call).toMatchObject({ method: 'POST', path: 'P1/live_videos' });
    expect(call.params).toMatchObject({
      status: 'UNPUBLISHED',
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
    const list = await api.listLiveVideos('P1', 'page-token');
    expect(list.map((v) => v.title)).toEqual(['One', 'Two']);
    expect(JSON.parse(fb.calls.at(-1)!.params.broadcast_status!)).toEqual([
      'UNPUBLISHED',
      'SCHEDULED_UNPUBLISHED',
      'LIVE',
    ]);
  });

  it('retries the list without planned_start_time if the field is unknown', async () => {
    const fb = fakeFacebook({
      failOn: { path: 'GET P1/live_videos', code: 100, message: 'nonexisting field', times: 1 },
    });
    const api = createFacebookApi(token, fb.fetchImpl);
    await expect(api.listLiveVideos('P1', 'page-token')).resolves.toEqual([]);
    const lists = fb.calls.filter((c) => c.path === 'P1/live_videos');
    expect(lists[0]?.params.fields).toContain('planned_start_time');
    expect(lists[1]?.params.fields).not.toContain('planned_start_time');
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
      'Sign in again',
    );
  });

  it('splits the RTMPS URL into server and key', () => {
    expect(splitStreamUrl('rtmps://live-api-s.facebook.com:443/rtmp/FB-123-0?s_bl=1&a=b')).toEqual({
      server: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      key: 'FB-123-0?s_bl=1&a=b',
    });
  });
});

describe('Facebook going live', () => {
  it('publishes once video arrives and waits for LIVE', async () => {
    const fb = fakeFacebook({ refuseGoLive: 1 });
    const api = createFacebookApi(token, fb.fetchImpl);
    const v = await api.createLiveVideo({ kind: 'page', id: 'P1' }, { title: 'x' }, 'pt');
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
    const v = await api.createLiveVideo({ kind: 'page', id: 'P1' }, { title: 'x' }, 'pt');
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
    const v2 = await api2.createLiveVideo({ kind: 'page', id: 'P1' }, { title: 'x' }, 'pt');
    await expect(ensureFacebookLive(api2, v2.id, 'pt', { sleep: noSleep })).rejects.toThrow(
      'missing a Facebook permission',
    );
  });

  it('ends a live video, and leaves one that never went live', async () => {
    const fb = fakeFacebook();
    const api = createFacebookApi(token, fb.fetchImpl);
    const live = await api.createLiveVideo({ kind: 'page', id: 'P1' }, { title: 'a' }, 'pt');
    const idle = await api.createLiveVideo({ kind: 'page', id: 'P1' }, { title: 'b' }, 'pt');
    fb.startIngest(live.id);
    await ensureFacebookLive(api, live.id, 'pt', { sleep: noSleep });
    await expect(endFacebookLive(api, live.id, 'pt')).resolves.toBe('completed');
    expect(fb.videos.get(live.id)?.status).toBe('VOD');
    await expect(endFacebookLive(api, idle.id, 'pt')).resolves.toBe('notLive');
    expect(fb.videos.get(idle.id)?.status).toBe('UNPUBLISHED');
  });
});
