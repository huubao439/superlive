/** In-memory stand-in for the Facebook Graph API (Live Video API), for unit tests. */
export type FbCall = { method: string; path: string; params: Record<string, string> };

export function fakeFacebook(
  opts: {
    /** Fail a call with a Graph error, e.g. { path: 'POST me/live_videos', code: 200 }. */
    failOn?: { path: string; code: number; subcode?: number; message?: string; times?: number };
    /** goLive is refused this many times first (Facebook not receiving video yet). */
    refuseGoLive?: number;
  } = {},
) {
  const calls: FbCall[] = [];
  const videos = new Map<
    string,
    { owner: string; title: string; status: string; receiving: boolean }
  >();
  let n = 0;
  let refusals = opts.refuseGoLive ?? 0;
  let failures = opts.failOn?.times ?? Infinity;

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const error = (code: number, message: string, subcode?: number) =>
    json(400, { error: { message, type: 'OAuthException', code, error_subcode: subcode } });

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^\/v\d+\.\d+\//, '');
    const method = init?.method ?? 'GET';
    const params = Object.fromEntries(
      method === 'GET'
        ? url.searchParams.entries()
        : init?.body instanceof FormData
          ? [...(init.body as unknown as Iterable<[string, unknown]>)].map(([k, v]) => [
              k,
              typeof v === 'string' ? v : '<file>',
            ])
          : new URLSearchParams(String(init?.body ?? '')).entries(),
    );
    calls.push({ method, path, params });

    if (opts.failOn && opts.failOn.path === `${method} ${path}` && failures > 0) {
      failures -= 1;
      return error(opts.failOn.code, opts.failOn.message ?? 'failed', opts.failOn.subcode);
    }

    if (method === 'GET' && path === 'me') {
      return json(200, {
        id: 'U1',
        name: 'Coach Minh',
        picture: { data: { url: 'https://x/me.jpg' } },
      });
    }
    if (method === 'GET' && path === 'me/permissions') {
      return json(200, { data: [{ permission: 'publish_video', status: 'declined' }] });
    }
    if (method === 'GET' && path === 'me/accounts') {
      return json(200, { data: [{ id: 'P1', name: 'OTSV FC', access_token: 'page-token' }] });
    }
    const list = /^(\w+)\/live_videos$/.exec(path);
    if (list && method === 'GET') {
      const want = JSON.parse(params.broadcast_status ?? '[]') as string[];
      const data = [...videos.entries()]
        .filter(([, v]) => v.owner === list[1] && want.includes(v.status))
        .map(([id, v]) => ({
          id,
          title: v.title,
          status: v.status,
          secure_stream_url: `rtmps://live-api-s.facebook.com:443/rtmp/FB-${id}-0?s_bl=1`,
        }));
      return json(200, { data });
    }
    if (list && method === 'POST') {
      const id = `v${++n}`;
      videos.set(id, {
        owner: list[1]!,
        title: params.title ?? '',
        status: params.status ?? 'UNPUBLISHED',
        receiving: false,
      });
      return json(200, {
        id,
        ...(params.status === 'SCHEDULED_UNPUBLISHED' ? { event_id: `9${n}` } : {}),
        stream_url: `rtmp://live-api-s.facebook.com:80/rtmp/FB-${id}-0?s_bl=1`,
        secure_stream_url: `rtmps://live-api-s.facebook.com:443/rtmp/FB-${id}-0?s_bl=1`,
      });
    }
    if (method === 'POST' && path === 'P1/photos') return json(200, { id: 'photo1' });
    if (method === 'GET' && path === 'photo1') {
      return json(200, { images: [{ source: 'https://scontent.example/cover.jpg' }] });
    }
    const one = /^(v\d+)$/.exec(path);
    if (one) {
      const v = videos.get(one[1]!);
      if (!v) return error(100, 'Unsupported get request');
      if (method === 'GET') {
        return json(200, {
          id: one[1],
          title: v.title,
          status: v.status,
          secure_stream_url: `rtmps://live-api-s.facebook.com:443/rtmp/FB-${one[1]}-0?s_bl=1`,
          permalink_url: `/watch/live/?v=${one[1]}`,
        });
      }
      if (method === 'DELETE') {
        videos.delete(one[1]!);
        return json(200, { success: true });
      }
      if (params.status === 'SCHEDULED_CANCELED') {
        v.status = 'SCHEDULED_CANCELED';
        return json(200, { id: one[1] });
      }
      if (params.title || params.event_params) {
        v.title = params.title ?? v.title;
        return json(200, { id: one[1] });
      }
      if (params.status === 'LIVE_NOW') {
        if (refusals > 0 || !v.receiving) {
          refusals -= 1;
          return error(100, 'The live video is not receiving a stream');
        }
        v.status = 'LIVE';
        return json(200, { id: one[1] });
      }
      if (params.end_live_video === 'true') {
        v.status = 'VOD';
        return json(200, { id: one[1] });
      }
    }
    return error(100, `unexpected ${method} ${path}`);
  }) as typeof fetch;

  return {
    fetchImpl,
    calls,
    videos,
    /** The encoder is sending video to this live video. */
    startIngest(id: string) {
      const v = videos.get(id);
      if (v) v.receiving = true;
    },
  };
}
