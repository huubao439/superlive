/**
 * Minimal Graph API client for Facebook Live (Live Video API).
 * https://developers.facebook.com/docs/live-video-api/
 */
import { GRAPH_BASE } from './config';
import { t } from '../i18n';

export type FacebookUser = { id: string; name: string; pictureUrl?: string };

/** Where a live video is posted: your profile or a Page you manage. */
export type FacebookTarget = {
  kind: 'profile' | 'page';
  id: string;
  name: string;
  pictureUrl?: string;
};
export type FacebookPage = FacebookTarget & { kind: 'page'; accessToken: string };

/** Who can see a live video on your profile (Pages are always public). */
export type FacebookPrivacy = 'EVERYONE' | 'ALL_FRIENDS' | 'SELF';

export type LiveVideoStatus =
  | 'UNPUBLISHED'
  | 'SCHEDULED_UNPUBLISHED'
  | 'SCHEDULED_LIVE'
  | 'SCHEDULED_CANCELED'
  | 'LIVE_NOW'
  | 'LIVE'
  | 'LIVE_STOPPED'
  | 'PROCESSING'
  | 'VOD'
  | string;

export type FacebookLiveVideo = {
  id: string;
  title: string;
  description: string;
  status: LiveVideoStatus;
  secureStreamUrl?: string;
  permalinkUrl?: string;
  /** Epoch ms of the planned start (scheduled videos). */
  plannedStartTime?: number;
  creationTime?: number;
  /** The public Facebook event made for a scheduled live video (only known when creating it). */
  eventId?: string;
};

export class FacebookError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | undefined,
    readonly subcode: number | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'FacebookError';
  }
}

/** Plain-language messages for the errors an operator can actually hit. */
export function friendlyFacebookError(
  code: number | undefined,
  subcode: number | undefined,
  apiMessage: string,
): string {
  if (subcode === 1363120) {
    return t('Facebook only allows live video from accounts that are at least 60 days old.');
  }
  if (subcode === 1363144) {
    return t(
      'Facebook needs the profile or Page to have at least 100 followers before it can go live.',
    );
  }
  if (code === 190) return t('Your Facebook sign-in has expired. Sign in again.');
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return t('Facebook API limit reached. Wait a few minutes and try again.');
  }
  if (code === 10 || code === 200 || (code !== undefined && code >= 200 && code < 300)) {
    return t(
      'SuperLive is missing a Facebook permission ({apiMessage}). Sign out, sign in again and allow everything it asks for. While the Meta app is in development mode, only people with a role on the app can grant these permissions.',
      { apiMessage },
    );
  }
  return code !== undefined
    ? t('Facebook error {code}: {apiMessage}', { code, apiMessage })
    : t('Facebook error: {apiMessage}', { apiMessage });
}

type Params = Record<string, string | undefined>;

const encode = (params: Params) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
    .join('&');

const toMs = (t?: string | number) =>
  t === undefined ? undefined : typeof t === 'number' ? t * 1000 : Date.parse(t) || undefined;

type RawLiveVideo = {
  id: string;
  title?: string;
  description?: string;
  status?: string;
  secure_stream_url?: string;
  stream_url?: string;
  permalink_url?: string;
  planned_start_time?: string | number;
  creation_time?: string;
  event_id?: string;
};

function toLiveVideo(v: RawLiveVideo): FacebookLiveVideo {
  return {
    id: v.id,
    title: v.title ?? '',
    description: v.description ?? '',
    status: v.status ?? 'UNPUBLISHED',
    secureStreamUrl: v.secure_stream_url ?? v.stream_url,
    permalinkUrl: v.permalink_url
      ? v.permalink_url.startsWith('http')
        ? v.permalink_url
        : `https://www.facebook.com${v.permalink_url}`
      : undefined,
    plannedStartTime: toMs(v.planned_start_time),
    creationTime: toMs(v.creation_time),
    eventId: v.event_id,
  };
}

const LIST_FIELDS = 'id,title,description,status,secure_stream_url,permalink_url,creation_time';

export function createFacebookApi(
  getUserToken: () => Promise<string>,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
) {
  /** GET sends params in the URL; POST/DELETE as a form body. `token` overrides the user token. */
  async function request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    params: Params,
    token?: string,
    file?: Blob,
  ) {
    const access_token = token ?? (await getUserToken());
    const all = { ...params, access_token };
    const url = method === 'GET' ? `${GRAPH_BASE}/${path}?${encode(all)}` : `${GRAPH_BASE}/${path}`;
    let body: string | FormData | undefined;
    if (file) {
      body = new FormData();
      for (const [k, v] of Object.entries(all)) if (v !== undefined) body.append(k, v);
      body.append('source', file);
    } else if (method !== 'GET') body = encode(all);
    const res = await fetchImpl(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(typeof body === 'string'
          ? { 'Content-Type': 'application/x-www-form-urlencoded' }
          : {}),
      },
      body,
    });
    const text = await res.text();
    const json = (text ? JSON.parse(text) : {}) as {
      error?: { message?: string; code?: number; error_subcode?: number };
    };
    if (!res.ok || json.error) {
      const err = json.error;
      const message = err?.message ?? res.statusText ?? t('request failed');
      throw new FacebookError(
        res.status,
        err?.code,
        err?.error_subcode,
        friendlyFacebookError(err?.code, err?.error_subcode, message),
      );
    }
    return json as T;
  }

  return {
    async getMe(): Promise<FacebookUser> {
      const r = await request<{ id: string; name?: string; picture?: { data?: { url?: string } } }>(
        'GET',
        'me',
        { fields: 'id,name,picture.width(100).height(100)' },
      );
      return { id: r.id, name: r.name ?? 'Facebook user', pictureUrl: r.picture?.data?.url };
    },

    /** Pages the user manages, each with its own Page access token (kept in memory only). */
    async getPages(): Promise<FacebookPage[]> {
      type R = {
        data?: {
          id: string;
          name?: string;
          access_token?: string;
          picture?: { data?: { url?: string } };
        }[];
        paging?: { cursors?: { after?: string }; next?: string };
      };
      // Follow the cursors so people with many Pages see all of them (at most 10 pages of 100).
      const all: NonNullable<R['data']> = [];
      let after: string | undefined;
      for (let i = 0; i < 10; i++) {
        const r = await request<R>('GET', 'me/accounts', {
          fields: 'id,name,access_token,picture.width(100).height(100)',
          limit: '100',
          ...(after ? { after } : {}),
        });
        all.push(...(r.data ?? []));
        after = r.paging?.next ? r.paging.cursors?.after : undefined;
        if (!after) break;
      }
      return all
        .filter((p) => p.access_token)
        .map((p) => ({
          kind: 'page' as const,
          id: p.id,
          name: p.name ?? 'Page',
          pictureUrl: p.picture?.data?.url,
          accessToken: p.access_token!,
        }));
    },

    /** Upcoming (unpublished / scheduled) and live videos of a profile or Page, newest first. */
    async listLiveVideos(targetId: string, token?: string): Promise<FacebookLiveVideo[]> {
      const params = {
        broadcast_status: JSON.stringify(['UNPUBLISHED', 'SCHEDULED_UNPUBLISHED', 'LIVE']),
        limit: '25',
      };
      type R = { data?: RawLiveVideo[] };
      let r: R;
      try {
        r = await request<R>(
          'GET',
          `${targetId}/live_videos`,
          {
            ...params,
            fields: `${LIST_FIELDS},planned_start_time`,
          },
          token,
        );
      } catch (e) {
        // Older/other API versions may not know planned_start_time: list without it.
        if (!(e instanceof FacebookError && e.code === 100)) throw e;
        r = await request<R>(
          'GET',
          `${targetId}/live_videos`,
          { ...params, fields: LIST_FIELDS },
          token,
        );
      }
      return (r.data ?? []).map(toLiveVideo).filter((v) => v.status !== 'VOD');
    },

    /**
     * Creates a live video that waits for the stream: UNPUBLISHED (start now; Facebook may delete
     * it after a few hours unused) or SCHEDULED_UNPUBLISHED with a start time (up to 7 days ahead).
     */
    async createLiveVideo(
      target: Pick<FacebookTarget, 'kind' | 'id'>,
      opts: {
        title: string;
        description?: string;
        privacy?: FacebookPrivacy;
        scheduledAt?: number;
        /** Web address of the event's cover photo (scheduled videos). */
        coverUrl?: string;
      },
      token?: string,
    ): Promise<FacebookLiveVideo> {
      const start = opts.scheduledAt ? Math.floor(opts.scheduledAt / 1000) : undefined;
      const r = await request<RawLiveVideo>(
        'POST',
        `${target.id}/live_videos`,
        {
          title: opts.title.slice(0, 254),
          description: opts.description || undefined,
          status: opts.scheduledAt ? 'SCHEDULED_UNPUBLISHED' : 'UNPUBLISHED',
          event_params:
            start === undefined
              ? undefined
              : opts.coverUrl
                ? JSON.stringify({ start_time: start, cover: opts.coverUrl })
                : String(start),
          privacy:
            target.kind === 'profile' && opts.privacy
              ? JSON.stringify({ value: opts.privacy })
              : undefined,
          enable_backup_ingest: 'false',
        },
        token,
      );
      return {
        ...toLiveVideo(r),
        title: opts.title,
        description: opts.description ?? '',
        status: opts.scheduledAt ? 'SCHEDULED_UNPUBLISHED' : 'UNPUBLISHED',
        plannedStartTime: opts.scheduledAt,
      };
    },

    /**
     * Puts a picture on Facebook without posting it (temporary: removed after about a day) and
     * returns its web address, which is what an event cover needs.
     */
    async uploadPicture(pageId: string, file: Blob, token: string): Promise<string> {
      const photo = await request<{ id: string }>(
        'POST',
        `${pageId}/photos`,
        { published: 'false', temporary: 'true' },
        token,
        file,
      );
      const r = await request<{ images?: { source?: string }[] }>(
        'GET',
        photo.id,
        { fields: 'images' },
        token,
      );
      const url = r.images?.[0]?.source;
      if (!url) throw new Error(t('Facebook did not return a link for the picture.'));
      return url;
    },

    /** People watching a live video now; null when Facebook doesn't say. */
    async getViewers(id: string, token?: string): Promise<number | null> {
      const r = await request<{ live_views?: number }>('GET', id, { fields: 'live_views' }, token);
      return typeof r.live_views === 'number' ? r.live_views : null;
    },

    async getLiveVideo(id: string, token?: string): Promise<FacebookLiveVideo> {
      const r = await request<RawLiveVideo>('GET', id, { fields: LIST_FIELDS }, token);
      return toLiveVideo(r);
    },

    /** Publishes the video now. Facebook goes live once it is receiving the stream. */
    async goLive(id: string, token?: string): Promise<void> {
      await request('POST', id, { status: 'LIVE_NOW' }, token);
    },

    async endLiveVideo(id: string, token?: string): Promise<void> {
      await request('POST', id, { end_live_video: 'true' }, token);
    },

    async deleteLiveVideo(id: string, token?: string): Promise<void> {
      await request('DELETE', id, {}, token);
    },
  };
}

export type FacebookApi = ReturnType<typeof createFacebookApi>;

/**
 * Splits Facebook's secure_stream_url into the RTMPS server and the stream key ("everything after
 * /rtmp/", including any query string).
 */
export function splitStreamUrl(url: string): { server: string; key: string } {
  const i = url.indexOf('/rtmp/');
  if (i >= 0) return { server: url.slice(0, i + 6), key: url.slice(i + 6) };
  const j = url.lastIndexOf('/');
  return { server: url.slice(0, j + 1), key: url.slice(j + 1) };
}
