/**
 * Minimal YouTube Data API v3 client for live streaming (quota: 1 unit per call).
 * https://developers.google.com/youtube/v3/live/docs
 */
const BASE = 'https://youtube.googleapis.com/youtube/v3';

export type Privacy = 'public' | 'unlisted' | 'private';

export type Channel = { id: string; title: string; thumbnailUrl?: string };

export type CreatedStream = { id: string; rtmpUrl: string; streamKey: string };

export type LifeCycleStatus =
  | 'created'
  | 'ready'
  | 'testStarting'
  | 'testing'
  | 'liveStarting'
  | 'live'
  | 'complete'
  | 'revoked';

export type StreamStatus = 'created' | 'ready' | 'active' | 'inactive' | 'error';

export class YouTubeError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'YouTubeError';
  }
}

/** Plain-language messages for the errors an operator can actually hit. */
export function friendlyYouTubeError(
  status: number,
  reason: string | undefined,
  apiMessage: string,
): string {
  switch (reason) {
    case 'liveStreamingNotEnabled':
      return "Live streaming isn't enabled on this YouTube channel. Turn it on at youtube.com/features (it needs phone verification and can take up to 24 hours), then try again.";
    case 'livePermissionBlocked':
      return 'YouTube has blocked live streaming on this channel. Check YouTube Studio for restrictions or strikes.';
    case 'insufficientLivePermissions':
      return 'This Google account is not allowed to create live streams on the channel.';
    case 'userBroadcastsExceedLimit':
      return 'YouTube says this channel has too many scheduled broadcasts. Delete old ones in YouTube Studio.';
    case 'userRequestsExceedRateLimit':
    case 'rateLimitExceeded':
    case 'quotaExceeded':
      return 'YouTube API limit reached. Wait a few minutes (the daily quota resets at midnight Pacific time).';
    case 'concurrentBroadcastsExceedLimit':
      return 'Another broadcast is already live on this channel. End it in YouTube Studio first.';
  }
  if (status === 401) return 'Your Google sign-in has expired. Sign in again.';
  if (status === 403 && /scope|permission/i.test(apiMessage)) {
    return 'SuperLive is missing permission to manage your YouTube channel. Sign out and sign in again, and allow YouTube access.';
  }
  return `YouTube error ${status}${reason ? ` (${reason})` : ''}: ${apiMessage}`;
}

type Query = Record<string, string | undefined>;

export function createYouTubeApi(
  getToken: () => Promise<string>,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
) {
  async function request<T>(method: string, path: string, query: Query, body?: unknown) {
    const qs = Object.entries(query)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
      .join('&');
    const token = await getToken();
    const res = await fetchImpl(`${BASE}/${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const json = text ? (JSON.parse(text) as unknown) : {};
    if (!res.ok) {
      const err = (json as { error?: { message?: string; errors?: { reason?: string }[] } }).error;
      const reason = err?.errors?.[0]?.reason;
      const message = err?.message ?? res.statusText ?? 'request failed';
      throw new YouTubeError(res.status, reason, friendlyYouTubeError(res.status, reason, message));
    }
    return json as T;
  }

  return {
    async getMyChannel(): Promise<Channel | null> {
      type R = {
        items?: {
          id: string;
          snippet?: { title?: string; thumbnails?: { default?: { url?: string } } };
        }[];
      };
      const r = await request<R>('GET', 'channels', { part: 'snippet', mine: 'true' });
      const item = r.items?.[0];
      if (!item) return null;
      return {
        id: item.id,
        title: item.snippet?.title ?? 'YouTube channel',
        thumbnailUrl: item.snippet?.thumbnails?.default?.url,
      };
    },

    /**
     * Auto-start on (YouTube goes live when video arrives), auto-stop off (a reconnect must not
     * end the broadcast; we transition to `complete` on Stop), monitor stream off (so we may
     * transition straight to `live` if auto-start doesn't kick in).
     */
    async insertBroadcast(opts: {
      title: string;
      privacy: Privacy;
      scheduledStartTime: string;
    }): Promise<{ id: string }> {
      return request<{ id: string }>(
        'POST',
        'liveBroadcasts',
        { part: 'snippet,status,contentDetails' },
        {
          snippet: { title: opts.title.slice(0, 100), scheduledStartTime: opts.scheduledStartTime },
          status: { privacyStatus: opts.privacy, selfDeclaredMadeForKids: false },
          contentDetails: {
            enableAutoStart: true,
            enableAutoStop: false,
            enableDvr: true,
            latencyPreference: 'low',
            monitorStream: { enableMonitorStream: false },
          },
        },
      );
    },

    /** One stream per broadcast; prefers the RTMPS ingest address. */
    async insertStream(opts: { title: string }): Promise<CreatedStream> {
      type R = {
        id: string;
        cdn?: {
          ingestionInfo?: {
            ingestionAddress?: string;
            rtmpsIngestionAddress?: string;
            streamName?: string;
          };
        };
      };
      const r = await request<R>(
        'POST',
        'liveStreams',
        { part: 'snippet,cdn,contentDetails,status' },
        {
          snippet: { title: opts.title.slice(0, 128) },
          // resolution and frameRate must both be "variable" (or both fixed).
          cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' },
          contentDetails: { isReusable: false },
        },
      );
      const info = r.cdn?.ingestionInfo;
      const rtmpUrl = info?.rtmpsIngestionAddress || info?.ingestionAddress;
      if (!rtmpUrl || !info?.streamName) {
        throw new YouTubeError(500, 'noIngestionInfo', 'YouTube did not return an ingest address.');
      }
      return { id: r.id, rtmpUrl, streamKey: info.streamName };
    },

    async bind(broadcastId: string, streamId: string): Promise<void> {
      await request('POST', 'liveBroadcasts/bind', {
        id: broadcastId,
        streamId,
        part: 'id,contentDetails',
      });
    },

    async getBroadcastStatus(broadcastId: string): Promise<LifeCycleStatus | undefined> {
      type R = { items?: { status?: { lifeCycleStatus?: LifeCycleStatus } }[] };
      const r = await request<R>('GET', 'liveBroadcasts', { part: 'status', id: broadcastId });
      return r.items?.[0]?.status?.lifeCycleStatus;
    },

    async getStreamStatus(streamId: string): Promise<StreamStatus | undefined> {
      type R = { items?: { status?: { streamStatus?: StreamStatus } }[] };
      const r = await request<R>('GET', 'liveStreams', { part: 'status', id: streamId });
      return r.items?.[0]?.status?.streamStatus;
    },

    async transition(broadcastId: string, broadcastStatus: 'live' | 'complete'): Promise<void> {
      await request('POST', 'liveBroadcasts/transition', {
        id: broadcastId,
        broadcastStatus,
        part: 'status',
      });
    },

    async deleteBroadcast(broadcastId: string): Promise<void> {
      await request('DELETE', 'liveBroadcasts', { id: broadcastId });
    },

    async deleteStream(streamId: string): Promise<void> {
      await request('DELETE', 'liveStreams', { id: streamId });
    },
  };
}

export type YouTubeApi = ReturnType<typeof createYouTubeApi>;

export const watchUrl = (broadcastId: string) => `https://youtu.be/${broadcastId}`;
