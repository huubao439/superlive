import { createFacebookApi } from '../../../facebook/api';
import { createYouTubeApi } from '../../../youtube/api';
import { formatViewers } from '../formatViewers';

const token = async () => 'token';
const reply = (body: unknown) =>
  jest.fn(async (_url: RequestInfo | URL) => new Response(JSON.stringify(body), { status: 200 }));

describe('viewer count', () => {
  it('shortens big numbers', () => {
    expect([0, 987, 1000, 1234, 9960, 25_300, 999_600, 1_200_000].map(formatViewers)).toEqual([
      '0',
      '987',
      '1K',
      '1.2K',
      '10K',
      '25K',
      '1M',
      '1.2M',
    ]);
  });

  it('reads YouTube: a number, 0 when left out, null when the video is gone', async () => {
    const views = async (body: unknown) =>
      createYouTubeApi(token, reply(body) as unknown as typeof fetch).getViewers('b1');
    await expect(
      views({ items: [{ liveStreamingDetails: { concurrentViewers: '42' } }] }),
    ).resolves.toBe(42);
    await expect(views({ items: [{ liveStreamingDetails: {} }] })).resolves.toBe(0);
    await expect(views({ items: [] })).resolves.toBeNull();
  });

  it('reads Facebook live_views; null when it is not given', async () => {
    const some = reply({ id: 'v1', live_views: 7 });
    const api = createFacebookApi(token, some as unknown as typeof fetch);
    await expect(api.getViewers('v1', 'page-token')).resolves.toBe(7);
    expect(String(some.mock.calls[0]![0])).toContain('fields=live_views');
    const none = createFacebookApi(token, reply({ id: 'v1' }) as unknown as typeof fetch);
    await expect(none.getViewers('v1')).resolves.toBeNull();
  });
});
