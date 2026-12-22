import { useFacebookStore } from '../../store/facebookStore';
import {
  cancelFacebookMatch,
  listFacebookEvents,
  scheduleFacebookMatch,
  startFacebookLive,
  updateFacebookMatch,
} from '../controller';
import { fakeFacebook } from '../testing/fakeFacebook';

const mockSecrets = new Map<string, string>();
const mockStart = jest.fn(async (_server: string, _key: string) => undefined);
jest.mock('../../engine', () => ({
  engine: { startStream: (s: string, k: string) => mockStart(s, k) },
}));
jest.mock('../../lib/secrets', () => ({
  secrets: {
    get: async (k: string) => mockSecrets.get(k) ?? null,
    set: async (k: string, v: string) => void mockSecrets.set(k, v),
    remove: async (k: string) => void mockSecrets.delete(k),
  },
}));
jest.mock('../../lib/uploadFile', () => ({
  uploadFile: async () => new Blob(['jpeg'], { type: 'image/jpeg' }),
}));
jest.mock('../tokens', () => ({
  getFacebookToken: async () => 'user-token',
  clearFacebookToken: async () => undefined,
}));

const page = { kind: 'page' as const, id: 'P1', name: 'OTSV FC' };
const match = { home: 'OTSV', away: 'DEC', round: 'MATCHDAY 2', venue: 'Sân A' };
const at = Math.floor(Date.now() / 1000) * 1000 + 86_400_000;
const realFetch = global.fetch;

function use(fb: ReturnType<typeof fakeFacebook>) {
  global.fetch = fb.fetchImpl;
  return fb;
}

beforeEach(() => {
  useFacebookStore.setState({ events: {}, current: null });
  mockSecrets.clear();
  mockStart.mockClear();
});
afterEach(() => {
  global.fetch = realFetch;
});

describe('Facebook events for scheduled lives', () => {
  it('uploads the cover unpublished, sends its link and keeps the event', async () => {
    const fb = use(fakeFacebook());
    const v = await scheduleFacebookMatch(page, {
      title: 'Final',
      startsAt: at,
      coverUri: 'file:///c.jpg',
      match,
    });
    const photo = fb.calls.find((c) => c.path === 'P1/photos');
    expect(photo?.params).toMatchObject({
      published: 'false',
      temporary: 'true',
      source: '<file>',
      access_token: 'page-token',
    });
    const live = fb.calls.find((c) => c.method === 'POST' && c.path === 'P1/live_videos');
    expect(JSON.parse(live!.params.event_params!)).toEqual({
      start_time: at / 1000,
      cover: 'https://scontent.example/cover.jpg',
    });
    expect(v.coverError).toBeUndefined();
    expect(useFacebookStore.getState().events[v.id]).toEqual({
      targetId: 'P1',
      eventId: '91',
      startsAt: at,
      permalinkUrl: 'https://www.facebook.com/watch/live/?v=v1',
      coverUrl: 'https://scontent.example/cover.jpg',
      match,
    });
    // The stream address holds the key: secure storage only.
    expect(mockSecrets.get('facebook_stream_v1')).toContain('FB-v1');
    expect(JSON.stringify(useFacebookStore.getState())).not.toContain('FB-v1');
    // The list doesn't return the event or the time; the app fills them in.
    expect((await listFacebookEvents(page))[0]).toMatchObject({
      eventId: '91',
      plannedStartTime: at,
    });
  });

  it.each(['POST P1/photos', 'POST P1/live_videos'])(
    'still creates one live, without the cover, when %s refuses it',
    async (path) => {
      const fb = use(fakeFacebook({ failOn: { path, code: 1005, message: 'cover', times: 1 } }));
      const v = await scheduleFacebookMatch(page, {
        title: 'Final',
        startsAt: at,
        coverUri: 'file:///c.jpg',
        match,
      });
      expect(v.coverError).toContain('cover');
      expect(fb.videos.size).toBe(1);
      const last = fb.calls.filter((c) => c.method === 'POST').at(-1);
      expect(last?.params.event_params).toBe(String(at / 1000));
    },
  );

  it('says plainly that Facebook no longer schedules for apps', async () => {
    const path = 'POST P1/live_videos';
    const message = '(#100) Invalid broadcast status, Scheduled Live has been deprecated';
    const fb = use(fakeFacebook({ failOn: { path, code: 100, message } }));
    await expect(
      scheduleFacebookMatch(page, { title: 'Final', startsAt: at, match }),
    ).rejects.toThrow('no longer lets apps create scheduled lives');
    expect(fb.videos.size).toBe(0);
    expect(useFacebookStore.getState().events).toEqual({});
  });

  it('edits only what changed and cancels', async () => {
    const fb = use(fakeFacebook());
    const { id } = await scheduleFacebookMatch(page, { title: 'Final', startsAt: at, match });
    const edit = { title: 'New', description: '', match };
    await updateFacebookMatch(page, id, { ...edit, startsAt: at });
    expect(fb.calls.at(-1)?.params).toMatchObject({ title: 'New' });
    expect(fb.calls.at(-1)?.params.event_params).toBeUndefined();
    await updateFacebookMatch(page, id, { ...edit, startsAt: at + 60_000 });
    expect(fb.calls.at(-1)?.params.event_params).toBe(String(at / 1000 + 60));
    await cancelFacebookMatch(page, id);
    expect(fb.videos.get(id)?.status).toBe('SCHEDULED_CANCELED');
    expect(await listFacebookEvents(page)).toEqual([]);
    expect(mockSecrets.size).toBe(0);
  });

  it('lists hand-made events and a match whose kick-off has passed', async () => {
    const fb = use(fakeFacebook());
    const { id } = await scheduleFacebookMatch(page, { title: 'Late', startsAt: at, match });
    fb.videos.get(id)!.status = 'SCHEDULED_LIVE'; // no longer in the scheduled list
    const hand = {
      owner: 'P1',
      title: 'By hand',
      status: 'SCHEDULED_UNPUBLISHED',
      receiving: false,
    };
    fb.videos.set('v77', hand);
    const list = await listFacebookEvents(page);
    expect(list.map((v) => v.title)).toEqual(['Late', 'By hand']);
    expect(list[1]?.plannedStartTime).toBeUndefined();
  });

  it('streams to the event’s own address; "now" lives are made at the start', async () => {
    const fb = use(fakeFacebook());
    const { id } = await scheduleFacebookMatch(page, { title: 'Final', startsAt: at, match });
    const target = { kind: 'facebook' as const, title: 'Final', target: page };
    await startFacebookLive({ ...target, liveVideoId: id, scheduled: true }, 'wait');
    expect(mockStart.mock.calls[0]?.[1]).toContain(`FB-${id}-`);
    expect(useFacebookStore.getState().current?.mode).toBe('wait');
    useFacebookStore.setState({ current: null });

    const now = { ...target, liveVideoId: '', now: { title: 'Final' } };
    const made = await startFacebookLive(now);
    expect(fb.videos.get(made.liveVideoId)?.status).toBe('LIVE_NOW');
    useFacebookStore.setState({ current: null });

    // The encoder can't start: the new live video is taken away again.
    mockStart.mockRejectedValueOnce(new Error('no camera'));
    const before = fb.videos.size;
    await expect(startFacebookLive(now)).rejects.toThrow('no camera');
    expect(fb.videos.size).toBe(before);
  });
});
