/** In-memory stand-in for the YouTube Live API, for unit tests. */
export type Call = { method: string; path: string; query: Record<string, string>; body?: unknown };

export function fakeYouTube(
  opts: {
    autoStart?: boolean;
    /** Broadcast must pass through `testing` before `live` (monitor stream on). */
    monitorStream?: boolean;
    failOn?: { path: string; status: number; reason: string; message?: string };
  } = {},
) {
  const calls: Call[] = [];
  const broadcasts = new Map<
    string,
    { life: string; streamId?: string; title: string; start: string; privacy: string }
  >();
  const streams = new Map<string, { status: string }>();
  const ingestOf = (id: string) => ({
    ingestionInfo: {
      ingestionAddress: 'rtmp://a.rtmp.youtube.com/live2',
      rtmpsIngestionAddress: 'rtmps://a.rtmps.youtube.com/live2',
      streamName: `key-${id}`,
    },
  });
  const raw = (id: string) => {
    const b = broadcasts.get(id)!;
    return {
      id,
      snippet: { title: b.title, scheduledStartTime: b.start },
      status: { privacyStatus: b.privacy, lifeCycleStatus: b.life },
      contentDetails: b.streamId ? { boundStreamId: b.streamId } : {},
    };
  };
  let n = 0;

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace('/youtube/v3/', '');
    const query = Object.fromEntries(url.searchParams.entries());
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, query, body });

    if (opts.failOn && opts.failOn.path === `${method} ${path}`) {
      return json(opts.failOn.status, {
        error: {
          code: opts.failOn.status,
          message: opts.failOn.message ?? 'failed',
          errors: [{ reason: opts.failOn.reason, message: opts.failOn.message ?? 'failed' }],
        },
      });
    }

    switch (`${method} ${path}`) {
      case 'GET channels':
        return json(200, {
          items: [
            {
              id: 'UC1',
              snippet: { title: 'OTSV TV', thumbnails: { default: { url: 'https://x/t.jpg' } } },
            },
          ],
        });
      case 'POST liveBroadcasts': {
        const id = `b${++n}`;
        const snippet = (body as { snippet: { title: string; scheduledStartTime: string } })
          .snippet;
        const status = (body as { status: { privacyStatus: string } }).status;
        broadcasts.set(id, {
          life: 'ready',
          title: snippet.title,
          start: snippet.scheduledStartTime,
          privacy: status.privacyStatus,
        });
        return json(200, raw(id));
      }
      case 'POST liveStreams': {
        const id = `s${++n}`;
        streams.set(id, { status: 'ready' });
        return json(200, {
          id,
          cdn: ingestOf(id),
        });
      }
      case 'POST liveBroadcasts/bind': {
        const b = broadcasts.get(query.id ?? '');
        if (!b)
          return json(404, {
            error: { message: 'nf', errors: [{ reason: 'liveBroadcastNotFound' }] },
          });
        b.streamId = query.streamId;
        return json(200, { id: query.id });
      }
      case 'GET liveBroadcasts': {
        if (query.broadcastStatus) {
          const want =
            query.broadcastStatus === 'active'
              ? ['live', 'liveStarting', 'testing']
              : query.broadcastStatus === 'completed'
                ? ['complete']
                : ['created', 'ready'];
          const ids = [...broadcasts.keys()].filter((id) =>
            want.includes(broadcasts.get(id)!.life),
          );
          return json(200, { items: ids.map(raw) });
        }
        const b = broadcasts.get(query.id ?? '');
        return json(200, { items: b ? [raw(query.id!)] : [] });
      }
      case 'GET liveStreams': {
        const s = streams.get(query.id ?? '');
        return json(200, {
          items: s
            ? [{ id: query.id, cdn: ingestOf(query.id!), status: { streamStatus: s.status } }]
            : [],
        });
      }
      case 'POST liveBroadcasts/transition': {
        const b = broadcasts.get(query.id ?? '');
        if (!b)
          return json(404, {
            error: { message: 'nf', errors: [{ reason: 'liveBroadcastNotFound' }] },
          });
        if (b.life === query.broadcastStatus) {
          return json(403, {
            error: { message: 'redundant', errors: [{ reason: 'redundantTransition' }] },
          });
        }
        if (opts.monitorStream && b.life === 'ready' && query.broadcastStatus === 'live') {
          return json(403, {
            error: { message: 'invalid', errors: [{ reason: 'invalidTransition' }] },
          });
        }
        b.life = query.broadcastStatus ?? b.life;
        return json(200, { status: { lifeCycleStatus: b.life } });
      }
      case 'DELETE liveBroadcasts':
        broadcasts.delete(query.id ?? '');
        return new Response(null, { status: 204 });
      case 'DELETE liveStreams':
        streams.delete(query.id ?? '');
        return new Response(null, { status: 204 });
    }
    return json(400, { error: { message: `unexpected ${method} ${path}` } });
  }) as typeof fetch;

  return {
    fetchImpl,
    calls,
    broadcasts,
    streams,
    /** The encoder starts sending: the stream becomes active (and auto-start goes live). */
    startIngest(streamId: string) {
      const s = streams.get(streamId);
      if (s) s.status = 'active';
      if (opts.autoStart) {
        for (const b of broadcasts.values()) if (b.streamId === streamId) b.life = 'live';
      }
    },
  };
}
