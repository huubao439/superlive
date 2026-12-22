/**
 * Minimal Graph API client for Facebook Live (Live Video API).
 * https://developers.facebook.com/docs/live-video-api/
 */
import { GRAPH_BASE } from './config';
import { t } from '../i18n';
import { FacebookSignInRequiredError } from './errors';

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
  /** Epoch ms of the planned start, as saved on this phone (Facebook doesn't return it). */
  plannedStartTime?: number;
  creationTime?: number;
  /** The public Facebook event made for a scheduled live video (only known when creating it). */
  eventId?: string;
  coverUrl?: string;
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

/**
 * Plain-language messages for the errors an operator can actually hit. Facebook's own text is only
 * written to the console, never shown.
 */
export function friendlyFacebookError(code: number | undefined, subcode?: number): string {
  if (subcode === 1363120) {
    return t('Facebook only allows live video from accounts that are at least 60 days old.');
  }
  if (subcode === 1363144) {
    return t(
      'Facebook needs the profile or Page to have at least 100 followers before it can go live.',
    );
  }
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return t('Facebook API limit reached. Wait a few minutes and try again.');
  }
  if (code === 10 || (code !== undefined && code >= 200 && code < 300)) {
    return t(
      'SuperLive is missing a Facebook permission. Sign out, sign in again and allow everything it asks for. While the Meta app is in development mode, only people with a role on the app can use it.',
    );
  }
  if (code === 1000) {
    return t(
      'Facebook did not accept the kick-off time. It must be in the future and at most 7 days ahead.',
    );
  }
  if (code === 1005) return t('Facebook did not accept the cover photo.');
  if (code === 368) return t('Facebook has temporarily blocked this action. Try again later.');
  if (code === 1 || code === 2) {
    return t('Facebook has a temporary problem. Try again in a minute.');
  }
  return t('Facebook could not do this (error {code}). Try again.', { code: code ?? '?' });
}

/** Facebook won't create scheduled lives for apps any more ("Scheduled Live has been deprecated"). */
export class FacebookSchedulingOffError extends FacebookError {
  constructor(cause: FacebookError) {
    super(
      cause.status,
      cause.code,
      cause.subcode,
      t(
        'Facebook refused to schedule this: it no longer lets apps create scheduled lives. Create the event in Live Producer on a computer, then refresh the list here to look for it.',
      ),
    );
    this.name = 'FacebookSchedulingOffError';
  }
}

type Params = Record<string, string | undefined>;

const encode = (params: Params) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
    .join('&');

const toMs = (time?: string) => (time ? Date.parse(time) || undefined : undefined);

type RawLiveVideo = {
  id: string;
  title?: string;
  description?: string;
  status?: string;
  secure_stream_url?: string;
  stream_url?: string;
  permalink_url?: string;
  creation_time?: string;
  event_id?: string;
  video?: { picture?: string };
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
    creationTime: toMs(v.creation_time),
    eventId: v.event_id,
    coverUrl: v.video?.picture,
  };
}

/** Ended or cancelled: it can't be streamed to any more. */
export const isOver = (status: LiveVideoStatus) =>
  ['VOD', 'PROCESSING', 'LIVE_STOPPED', 'SCHEDULED_CANCELED'].includes(status);

/** The start time, with the cover's web address if there is one. */
function eventParams(startMs?: number, cover?: string): string | undefined {
  if (!startMs) return undefined;
  const start_time = Math.floor(startMs / 1000);
  return cover ? JSON.stringify({ start_time, cover }) : String(start_time);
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
    const init: RequestInit = {
      method,
      headers: {
        Accept: 'application/json',
        ...(typeof body === 'string'
          ? { 'Content-Type': 'application/x-www-form-urlencoded' }
          : {}),
      },
      body,
    };
    let res: Response;
    let text: string;
    try {
      res = await fetchImpl(url, init);
      text = await res.text();
    } catch (e) {
      console.log('Facebook request failed', method, path, e instanceof Error ? e.message : e);
      throw new Error(t('Can’t reach Facebook. Check the internet connection and try again.'));
    }
    let json: { error?: { message?: string; code?: number; error_subcode?: number } } = {};
    try {
      if (text) json = JSON.parse(text);
    } catch {
      json = { error: { message: 'not JSON' } };
    }
    if (!res.ok || json.error) {
      const err = json.error;
      console.log('Facebook error', method, path, res.status, JSON.stringify(err ?? null));
      if (err?.code === 190) {
        throw new FacebookSignInRequiredError(t('Please sign in to Facebook again.'));
      }
      throw new FacebookError(
        res.status,
        err?.code,
        err?.error_subcode,
        friendlyFacebookError(err?.code, err?.error_subcode),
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

    /** Permissions the person said no to in the sign-in window. */
    async getDeclined(): Promise<string[]> {
      const r = await request<{ data?: { permission: string; status: string }[] }>(
        'GET',
        'me/permissions',
        {},
      );
      return (r.data ?? []).filter((p) => p.status === 'declined').map((p) => p.permission);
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

    /**
     * Upcoming matches (also ones made by hand in Live Producer), other unpublished lives and what
     * is live now. All pages of the list are read, so no event is missed.
     */
    async listLiveVideos(targetId: string, token?: string): Promise<FacebookLiveVideo[]> {
      type R = {
        data?: RawLiveVideo[];
        paging?: { cursors?: { after?: string }; next?: string };
      };
      const read = async (statuses: string[], fields: string) => {
        const all: RawLiveVideo[] = [];
        let after: string | undefined;
        for (let i = 0; i < 5; i++) {
          const r = await request<R>(
            'GET',
            `${targetId}/live_videos`,
            { broadcast_status: JSON.stringify(statuses), limit: '50', fields, after },
            token,
          );
          all.push(...(r.data ?? []));
          after = r.paging?.next ? r.paging.cursors?.after : undefined;
          if (!after) break;
        }
        return all;
      };
      const readWithCover = async (statuses: string[]) => {
        try {
          return await read(statuses, `${LIST_FIELDS},video{picture}`);
        } catch (e) {
          // The picture is a nice-to-have: list without it if Facebook doesn't know the field.
          if (!(e instanceof FacebookError && e.code === 100)) throw e;
          return read(statuses, LIST_FIELDS);
        }
      };
      const [scheduled, others] = await Promise.all([
        readWithCover(['SCHEDULED_UNPUBLISHED']),
        readWithCover(['UNPUBLISHED', 'LIVE']),
      ]);
      return [...scheduled, ...others].map(toLiveVideo).filter((v) => !isOver(v.status));
    },

    /**
     * Creates a live video. With a start time (up to 7 days ahead) it is a scheduled event that
     * waits; without one it is LIVE_NOW: on air as soon as Facebook receives the stream.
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
      const r = await request<RawLiveVideo>(
        'POST',
        `${target.id}/live_videos`,
        {
          title: opts.title.slice(0, 254),
          description: opts.description || undefined,
          status: opts.scheduledAt ? 'SCHEDULED_UNPUBLISHED' : 'LIVE_NOW',
          event_params: eventParams(opts.scheduledAt, opts.coverUrl),
          privacy:
            target.kind === 'profile' && opts.privacy
              ? JSON.stringify({ value: opts.privacy })
              : undefined,
          enable_backup_ingest: 'false',
        },
        token,
      ).catch((e: unknown) => {
        // Seen on a real Page (2026-12-22): #100 "Scheduled Live has been deprecated", or just an
        // "unknown error" (1), whichever way event_params is written.
        const refused = e instanceof FacebookError && (e.code === 100 || e.code === 1);
        throw opts.scheduledAt && refused ? new FacebookSchedulingOffError(e) : e;
      });
      return {
        ...toLiveVideo(r),
        title: opts.title,
        description: opts.description ?? '',
        status: opts.scheduledAt ? 'SCHEDULED_UNPUBLISHED' : 'LIVE_NOW',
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

    /** Changes a scheduled live video; only what is given is sent. */
    async updateLiveVideo(
      id: string,
      changes: { title?: string; description?: string; scheduledAt?: number; coverUrl?: string },
      token?: string,
    ): Promise<void> {
      await request(
        'POST',
        id,
        {
          title: changes.title?.slice(0, 254),
          description: changes.description,
          event_params: eventParams(changes.scheduledAt, changes.coverUrl),
        },
        token,
      );
    },

    async cancelLiveVideo(id: string, token?: string): Promise<void> {
      await request('POST', id, { status: 'SCHEDULED_CANCELED' }, token);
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
