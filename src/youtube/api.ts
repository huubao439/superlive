import { t } from '../i18n'; /**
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

/** A broadcast ("event") on the channel, as listed in the app. */
export type YouTubeEvent = {
  id: string;
  title: string;
  description: string;
  scheduledStartTime?: string;
  privacy: Privacy;
  lifeCycleStatus: LifeCycleStatus;
  thumbnailUrl?: string;
  boundStreamId?: string;
  /** When the event was created, went live and ended (ISO times, from YouTube). */
  publishedAt?: string;
  actualStartTime?: string;
  actualEndTime?: string;
};

type RawBroadcast = {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    scheduledStartTime?: string;
    publishedAt?: string;
    actualStartTime?: string;
    actualEndTime?: string;
    thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
  };
  status?: { privacyStatus?: Privacy; lifeCycleStatus?: LifeCycleStatus };
  contentDetails?: { boundStreamId?: string };
};

function toEvent(b: RawBroadcast): YouTubeEvent {
  return {
    id: b.id,
    title: b.snippet?.title ?? '(untitled)',
    description: b.snippet?.description ?? '',
    scheduledStartTime: b.snippet?.scheduledStartTime,
    privacy: b.status?.privacyStatus ?? 'private',
    lifeCycleStatus: b.status?.lifeCycleStatus ?? 'created',
    thumbnailUrl: b.snippet?.thumbnails?.medium?.url ?? b.snippet?.thumbnails?.default?.url,
    boundStreamId: b.contentDetails?.boundStreamId,
    publishedAt: b.snippet?.publishedAt,
    actualStartTime: b.snippet?.actualStartTime,
    actualEndTime: b.snippet?.actualEndTime,
  };
}

/** Time an event is sorted by: when it went live, else when it was created or is planned. */
export function eventTime(e: YouTubeEvent): number {
  const iso = e.actualStartTime ?? e.publishedAt ?? e.scheduledStartTime;
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? ms : 0;
}

/** Live first, then everything else newest first (upcoming and ended together). */
export function sortEvents(events: YouTubeEvent[]): YouTubeEvent[] {
  const live = (e: YouTubeEvent) => (e.lifeCycleStatus === 'live' ? 1 : 0);
  return [...events].sort((a, b) => live(b) - live(a) || eventTime(b) - eventTime(a));
}

type RawStream = {
  id: string;
  cdn?: {
    ingestionInfo?: {
      ingestionAddress?: string;
      rtmpsIngestionAddress?: string;
      streamName?: string;
    };
  };
  status?: { streamStatus?: StreamStatus };
};

function toIngest(r: RawStream): CreatedStream | null {
  const info = r.cdn?.ingestionInfo;
  const rtmpUrl = info?.rtmpsIngestionAddress || info?.ingestionAddress;
  if (!rtmpUrl || !info?.streamName) return null;
  return { id: r.id, rtmpUrl, streamKey: info.streamName };
}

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
      return t(
        "Live streaming isn't enabled on this YouTube channel. Turn it on at youtube.com/features (it needs phone verification and can take up to 24 hours), then try again.",
      );
    case 'livePermissionBlocked':
      return t(
        'YouTube has blocked live streaming on this channel. Check YouTube Studio for restrictions or strikes.',
      );
    case 'insufficientLivePermissions':
      return t('This Google account is not allowed to create live streams on the channel.');
    case 'userBroadcastsExceedLimit':
      return t(
        'YouTube says this channel has too many scheduled broadcasts. Delete old ones in YouTube Studio.',
      );
    case 'userRequestsExceedRateLimit':
    case 'rateLimitExceeded':
    case 'quotaExceeded':
      return t(
        'YouTube API limit reached. Wait a few minutes (the daily quota resets at midnight Pacific time).',
      );
    case 'invalidScheduledStartTime':
      return t('The start time must be in the future.');
    case 'concurrentBroadcastsExceedLimit':
      return t(
        'Another broadcast is already live on this channel. End it in YouTube Studio first.',
      );
  }
  if (status === 401) return t('Your Google sign-in has expired. Sign in again.');
  if (status === 403 && /scope|permission/i.test(apiMessage)) {
    return t(
      'SuperLive is missing permission to manage your YouTube channel. Sign out and sign in again, and allow YouTube access.',
    );
  }
  return t('YouTube error {status}: {apiMessage}', {
    status: reason ? `${status} (${reason})` : status,
    apiMessage,
  });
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
      const message = err?.message ?? res.statusText ?? t('request failed');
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
        title: item.snippet?.title ?? t('YouTube channel'),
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
      description?: string;
      privacy: Privacy;
      scheduledStartTime: string;
      madeForKids?: boolean;
    }): Promise<YouTubeEvent> {
      const r = await request<RawBroadcast>(
        'POST',
        'liveBroadcasts',
        { part: 'snippet,status,contentDetails' },
        {
          snippet: {
            title: opts.title.slice(0, 100),
            ...(opts.description ? { description: opts.description.slice(0, 5000) } : {}),
            scheduledStartTime: opts.scheduledStartTime,
          },
          status: {
            privacyStatus: opts.privacy,
            selfDeclaredMadeForKids: opts.madeForKids ?? false,
          },
          contentDetails: {
            enableAutoStart: true,
            enableAutoStop: false,
            enableDvr: true,
            latencyPreference: 'low',
            monitorStream: { enableMonitorStream: false },
          },
        },
      );
      return toEvent(r);
    },

    /**
     * Live, upcoming and the latest ended broadcasts of the signed-in channel: live first, then
     * newest first, so an event that just ended stays in the list.
     */
    async listEvents(): Promise<YouTubeEvent[]> {
      const list = async (broadcastStatus: 'active' | 'upcoming' | 'completed', max: string) =>
        (
          await request<{ items?: RawBroadcast[] }>('GET', 'liveBroadcasts', {
            part: 'snippet,status,contentDetails',
            broadcastStatus,
            broadcastType: 'all',
            maxResults: max,
          })
        ).items ?? [];
      const [active, upcoming, completed] = await Promise.all([
        list('active', '25'),
        list('upcoming', '25'),
        list('completed', '15'),
      ]);
      const events = [...active, ...upcoming, ...completed].map(toEvent);
      const seen = new Set<string>();
      return sortEvents(events.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))));
    },

    async getEvent(broadcastId: string): Promise<YouTubeEvent | null> {
      const r = await request<{ items?: RawBroadcast[] }>('GET', 'liveBroadcasts', {
        part: 'snippet,status,contentDetails',
        id: broadcastId,
      });
      const b = r.items?.[0];
      return b ? toEvent(b) : null;
    },

    /** Ingest address + key of an existing stream (null if it has none or is gone). */
    async getStreamIngest(streamId: string): Promise<CreatedStream | null> {
      const r = await request<{ items?: RawStream[] }>('GET', 'liveStreams', {
        part: 'cdn,status',
        id: streamId,
      });
      const item = r.items?.[0];
      return item ? toIngest(item) : null;
    },

    /** Custom thumbnail (JPEG/PNG under 2 MB; the channel must be verified for custom thumbnails). */
    async setThumbnail(videoId: string, image: Blob): Promise<void> {
      const token = await getToken();
      const res = await fetchImpl(
        `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': image.type || 'image/jpeg' },
          body: image,
        },
      );
      if (!res.ok) {
        const text = await res.text();
        const err = text
          ? (JSON.parse(text) as { error?: { message?: string; errors?: { reason?: string }[] } })
              .error
          : undefined;
        const reason = err?.errors?.[0]?.reason;
        throw new YouTubeError(
          res.status,
          reason,
          friendlyYouTubeError(res.status, reason, err?.message ?? t('thumbnail upload failed')),
        );
      }
    },

    /** One stream per broadcast; prefers the RTMPS ingest address. */
    async insertStream(opts: { title: string }): Promise<CreatedStream> {
      const r = await request<RawStream>(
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
      const ingest = toIngest(r);
      if (!ingest) {
        throw new YouTubeError(
          500,
          'noIngestionInfo',
          t('YouTube did not return an ingest address.'),
        );
      }
      return ingest;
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

    /**
     * People watching a live broadcast now. YouTube leaves the number out when nobody is watching
     * (or the channel hides it): 0. Null if the video can't be read.
     */
    async getViewers(broadcastId: string): Promise<number | null> {
      type R = { items?: { liveStreamingDetails?: { concurrentViewers?: string } }[] };
      const r = await request<R>('GET', 'videos', {
        part: 'liveStreamingDetails',
        id: broadcastId,
      });
      const item = r.items?.[0];
      if (!item) return null;
      const n = Number(item.liveStreamingDetails?.concurrentViewers ?? 0);
      return Number.isFinite(n) ? n : null;
    },

    async getStreamStatus(streamId: string): Promise<StreamStatus | undefined> {
      type R = { items?: { status?: { streamStatus?: StreamStatus } }[] };
      const r = await request<R>('GET', 'liveStreams', { part: 'status', id: streamId });
      return r.items?.[0]?.status?.streamStatus;
    },

    async transition(
      broadcastId: string,
      broadcastStatus: 'testing' | 'live' | 'complete',
    ): Promise<void> {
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
