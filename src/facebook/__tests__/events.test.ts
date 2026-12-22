import { useFacebookStore } from '../../store/facebookStore';
import { createFacebookEvent, listFacebookEvents } from '../controller';
import { fakeFacebook } from '../testing/fakeFacebook';

jest.mock('../../engine', () => ({ engine: {} }));
jest.mock('../../lib/uploadFile', () => ({
  uploadFile: async () => new Blob(['jpeg'], { type: 'image/jpeg' }),
}));
jest.mock('../tokens', () => ({
  getFacebookToken: async () => 'user-token',
  clearFacebookToken: async () => undefined,
}));

const page = { kind: 'page' as const, id: 'P1', name: 'OTSV FC' };
const at = Math.floor(Date.now() / 1000) * 1000 + 86_400_000;
const realFetch = global.fetch;

function use(fb: ReturnType<typeof fakeFacebook>) {
  global.fetch = fb.fetchImpl;
  return fb;
}

beforeEach(() => useFacebookStore.setState({ events: {} }));
afterEach(() => {
  global.fetch = realFetch;
});

describe('Facebook events for scheduled lives', () => {
  it('uploads the cover unpublished, sends its link and keeps the event', async () => {
    const fb = use(fakeFacebook());
    const v = await createFacebookEvent(page, {
      title: 'Final',
      scheduledAt: at,
      coverUri: 'file:///c.jpg',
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
    expect(useFacebookStore.getState().events[v.id]).toEqual({ eventId: '91', startsAt: at });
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
      const v = await createFacebookEvent(page, {
        title: 'Final',
        scheduledAt: at,
        coverUri: 'file:///c.jpg',
      });
      expect(v.coverError).toContain('cover');
      expect(fb.videos.size).toBe(1);
      const last = fb.calls.filter((c) => c.method === 'POST').at(-1);
      expect(last?.params.event_params).toBe(String(at / 1000));
    },
  );

  it('keeps nothing for a live without a schedule', async () => {
    use(fakeFacebook());
    await createFacebookEvent(page, { title: 'Now' });
    expect(useFacebookStore.getState().events).toEqual({});
  });
});
