import { engine } from '../engine';
import { useFacebookStore } from '../store/facebookStore';
import {
  createFacebookApi,
  FacebookError,
  isOver,
  splitStreamUrl,
  type FacebookLiveVideo,
  type FacebookPage,
  type FacebookTarget,
} from './api';
import type { MatchDetails } from './match';
import { endFacebookLive, ensureFacebookLive, waitForFacebookStart } from './session';
import { clearFacebookToken, getFacebookToken } from './tokens';
import { t } from '../i18n';
import { secrets } from '../lib/secrets';
import { uploadFile } from '../lib/uploadFile';
import type { FacebookLiveTarget } from '../store/liveTargetStore';

/**
 * App-level Facebook operations: glue between the Graph API, the engine and the Facebook store.
 * Page access tokens and the ingest key are kept in memory only, never persisted.
 */
export const facebookApi = createFacebookApi(getFacebookToken);

const store = () => useFacebookStore.getState();
let pages: FacebookPage[] = [];
let ingest: { server: string; key: string } | null = null;
let generation = 0;

/** Reads the signed-in user and the Pages they manage. */
export async function loadFacebookAccount(): Promise<{ pages: FacebookPage[] }> {
  const me = await facebookApi.getMe();
  store().setAccount(me);
  const [list, declined] = await Promise.all([
    facebookApi.getPages().catch(() => []),
    facebookApi.getDeclined().catch(() => []),
  ]);
  pages = list;
  useFacebookStore.setState({ declined });
  const target = store().target;
  const stillValid =
    target &&
    (target.kind === 'profile' ? target.id === me.id : pages.some((p) => p.id === target.id));
  if (!stillValid)
    store().setTarget({ kind: 'profile', id: me.id, name: me.name, pictureUrl: me.pictureUrl });
  return { pages };
}

export function facebookPages(): FacebookPage[] {
  return pages;
}

/** The token to act as this target: the Page's own token, or the user token for the profile. */
async function tokenFor(target: FacebookTarget): Promise<string | undefined> {
  if (target.kind === 'profile') return undefined;
  let page = pages.find((p) => p.id === target.id);
  if (!page) {
    pages = await facebookApi.getPages();
    page = pages.find((p) => p.id === target.id);
  }
  if (!page)
    throw new Error(
      t('You no longer manage the Page "{name}". Pick another target.', { name: target.name }),
    );
  return page.accessToken;
}

const DAY = 24 * 60 * 60_000;

/** The event's RTMPS address holds its stream key, so it is kept in secure storage only. */
const streamSecret = (id: string) => `facebook_stream_${id}`;

function withSaved(v: FacebookLiveVideo): FacebookLiveVideo {
  const saved = store().events[v.id];
  return {
    ...v,
    plannedStartTime: saved?.startsAt,
    eventId: v.eventId ?? saved?.eventId,
    permalinkUrl: v.permalinkUrl ?? saved?.permalinkUrl,
    coverUrl: v.coverUrl ?? saved?.coverUrl,
  };
}

/** Live now first, then upcoming matches by kick-off (unknown times last), then the rest. */
export async function listFacebookEvents(target: FacebookTarget): Promise<FacebookLiveVideo[]> {
  const token = await tokenFor(target);
  const list = await facebookApi.listLiveVideos(target.id, token);
  // A match whose kick-off has passed can drop out of Facebook's "scheduled" list before the
  // stream has started (late kick-off): look those up one by one.
  const missing = Object.entries(store().events)
    .filter(([id, e]) => e.targetId === target.id && !list.some((v) => v.id === id))
    .filter(([, e]) => e.startsAt > Date.now() - DAY)
    .map(([id]) => id);
  const extra = await Promise.all(
    missing.map((id) => facebookApi.getLiveVideo(id, token).catch(() => null)),
  );
  const found = extra.filter((v): v is FacebookLiveVideo => v !== null && !isOver(v.status));
  const rank = (v: FacebookLiveVideo) =>
    v.status === 'LIVE' ? 0 : v.status.startsWith('SCHEDULED') ? 1 : 2;
  return [...list, ...found]
    .map(withSaved)
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.plannedStartTime ?? Infinity) - (b.plannedStartTime ?? Infinity) ||
        0,
    );
}

export async function getFacebookMatch(
  target: FacebookTarget,
  id: string,
): Promise<FacebookLiveVideo> {
  return withSaved(await facebookApi.getLiveVideo(id, await tokenFor(target)));
}

/**
 * Runs a create or edit with the cover's web address (events take an address, not a file, so the
 * picture is first put on the Page unpublished). If Facebook refuses the picture, it is done
 * without one and `coverError` says why.
 */
async function withCover<T>(
  target: FacebookTarget,
  token: string | undefined,
  coverUri: string | undefined,
  send: (coverUrl?: string) => Promise<T>,
): Promise<{ result: T; coverUrl?: string; coverError?: string }> {
  if (!coverUri || !token) return { result: await send() };
  let coverUrl: string;
  try {
    coverUrl = await facebookApi.uploadPicture(target.id, await uploadFile(coverUri), token);
  } catch (e) {
    return { result: await send(), coverError: e instanceof Error ? e.message : String(e) };
  }
  try {
    return { result: await send(coverUrl), coverUrl };
  } catch (e) {
    // Only when Facebook answered: after a lost connection it may have been done already.
    if (!(e instanceof FacebookError)) throw e;
    return { result: await send(), coverError: e.message };
  }
}

/** Schedules a match on a Page as a Facebook live video event. */
export async function scheduleFacebookMatch(
  target: FacebookTarget,
  opts: {
    title: string;
    description?: string;
    startsAt: number;
    coverUri?: string;
    match: MatchDetails;
  },
): Promise<{ id: string; coverError?: string }> {
  const token = await tokenFor(target);
  const { title, description, startsAt, match } = opts;
  const { result, coverUrl, coverError } = await withCover(target, token, opts.coverUri, (url) =>
    facebookApi.createLiveVideo(
      target,
      { title, description, scheduledAt: startsAt, coverUrl: url },
      token,
    ),
  );
  const save = (permalinkUrl?: string) =>
    store().rememberEvent(result.id, {
      targetId: target.id,
      startsAt,
      eventId: result.eventId,
      permalinkUrl,
      coverUrl,
      match,
    });
  save(result.permalinkUrl);
  if (result.secureStreamUrl) {
    await secrets.set(streamSecret(result.id), result.secureStreamUrl).catch(() => undefined);
  }
  if (!result.permalinkUrl) {
    const read = await facebookApi.getLiveVideo(result.id, token).catch(() => null);
    if (read?.permalinkUrl) save(read.permalinkUrl);
  }
  return { id: result.id, coverError };
}

/** Changes a scheduled match. `startsAt` is sent only when it changed (or with a new cover). */
export async function updateFacebookMatch(
  target: FacebookTarget,
  id: string,
  opts: {
    title: string;
    description: string;
    startsAt?: number;
    coverUri?: string;
    match: MatchDetails;
  },
): Promise<{ coverError?: string }> {
  const token = await tokenFor(target);
  const saved = store().events[id];
  const { title, description, startsAt } = opts;
  const moved = startsAt !== undefined && startsAt !== saved?.startsAt;
  const { coverUrl, coverError } = await withCover(target, token, opts.coverUri, (url) =>
    facebookApi.updateLiveVideo(
      id,
      { title, description, scheduledAt: moved || url ? startsAt : undefined, coverUrl: url },
      token,
    ),
  );
  if (startsAt !== undefined) {
    store().rememberEvent(id, {
      ...saved,
      targetId: target.id,
      startsAt,
      match: opts.match,
      coverUrl: coverUrl ?? saved?.coverUrl,
    });
  }
  return { coverError };
}

async function forget(id: string) {
  store().forgetEvent(id);
  await secrets.remove(streamSecret(id)).catch(() => undefined);
}

export async function cancelFacebookMatch(target: FacebookTarget, id: string): Promise<void> {
  await facebookApi.cancelLiveVideo(id, await tokenFor(target));
  await forget(id);
}

export async function deleteFacebookEvent(target: FacebookTarget, id: string): Promise<void> {
  await facebookApi.deleteLiveVideo(id, await tokenFor(target));
  await forget(id);
}

/**
 * Streams to the event's own RTMPS address (never the Page's default key). 'now' publishes it as
 * soon as Facebook has the video; 'wait' is a private preview until the event's start time. A
 * target with `now` has no live video yet: it is made here. Returns the target with its id.
 */
export async function startFacebookLive(
  target: FacebookLiveTarget,
  mode?: 'now' | 'wait',
): Promise<FacebookLiveTarget> {
  const open = store().current;
  if (open && open.liveVideoId !== target.liveVideoId) {
    throw new Error(
      t(
        'Another Facebook live video from an earlier stream is still open. End it from the Live screen first.',
      ),
    );
  }
  await getFacebookToken(); // expired sign-in: say so before anything starts
  const token = await tokenFor(target.target);
  const making = target.now && !open ? target.now : null;
  const video = making
    ? await facebookApi.createLiveVideo(target.target, making, token)
    : await facebookApi.getLiveVideo(target.liveVideoId, token);
  if (isOver(video.status))
    throw new Error(t('This Facebook live has ended or was cancelled. Choose or create another.'));
  const url = video.secureStreamUrl ?? (await secrets.get(streamSecret(video.id)));
  if (!url) throw new Error(t('Facebook did not return a stream address for this live video.'));
  ingest = splitStreamUrl(url);
  store().setCurrent({
    liveVideoId: video.id,
    target: target.target,
    title: target.title || video.title,
    permalinkUrl: video.permalinkUrl,
    mode: mode ?? open?.mode ?? 'now',
    phase: 'starting',
  });
  try {
    await engine.startStream(ingest.server, ingest.key);
  } catch (e) {
    store().setCurrent(null);
    ingest = null;
    // Don't leave an empty live video behind.
    if (making) await facebookApi.deleteLiveVideo(video.id, token).catch(() => undefined);
    throw e;
  }
  void superviseGoLive();
  return { ...target, liveVideoId: video.id };
}

/** "Start now" during the private preview: on air before kick-off. */
export function startFacebookNow(): void {
  if (!store().current) return;
  store().patchCurrent({ mode: 'now', phase: 'starting', message: undefined });
  void superviseGoLive();
}

export async function retryFacebookLive(): Promise<void> {
  const current = store().current;
  if (!current) return;
  store().patchCurrent({ phase: 'starting', message: undefined });
  if (!ingest) {
    // After a restart the address is gone from memory: read it again for the same live video.
    const fresh = await facebookApi.getLiveVideo(
      current.liveVideoId,
      await tokenFor(current.target),
    );
    if (!fresh.secureStreamUrl)
      throw new Error(t('Facebook did not return a stream address for this live video.'));
    ingest = splitStreamUrl(fresh.secureStreamUrl);
  }
  await engine.startStream(ingest.server, ingest.key);
  void superviseGoLive();
}

/** People watching the current live video; null when there is none or Facebook doesn't say. */
export async function getFacebookViewers(): Promise<number | null> {
  const current = store().current;
  if (!current) return null;
  return facebookApi.getViewers(current.liveVideoId, await tokenFor(current.target));
}

export function canRetryFacebookLive(): boolean {
  // The address is read again when it is not in memory (after a restart).
  return store().current !== null;
}

export async function endFacebookBroadcast(): Promise<void> {
  const current = store().current;
  if (!current) return;
  generation += 1;
  store().patchCurrent({ phase: 'ending' });
  try {
    const outcome = await endFacebookLive(
      facebookApi,
      current.liveVideoId,
      await tokenFor(current.target),
    );
    store().setLast({
      title: current.title,
      permalinkUrl: current.permalinkUrl,
      outcome,
      endedAt: Date.now(),
    });
  } catch (e) {
    store().setLast({
      title: current.title,
      permalinkUrl: current.permalinkUrl,
      outcome: 'error',
      message: t('Could not end the live video: {reason}. End it on Facebook.', {
        reason: e instanceof Error ? e.message : String(e),
      }),
      endedAt: Date.now(),
    });
  }
  store().setCurrent(null);
  ingest = null;
}

async function superviseGoLive(): Promise<void> {
  const gen = ++generation;
  const current = store().current;
  if (!current) return;
  try {
    const token = await tokenFor(current.target);
    const cancelled = () => gen !== generation || !store().current;
    let result: 'live' | 'timeout' | 'cancelled';
    if (current.mode === 'wait') {
      store().patchCurrent({ phase: 'preview' });
      result = await waitForFacebookStart(facebookApi, current.liveVideoId, token, { cancelled });
    } else {
      // Give Facebook a moment to receive the first video before publishing.
      await new Promise((r) => setTimeout(r, 3000));
      if (cancelled()) return;
      result = await ensureFacebookLive(facebookApi, current.liveVideoId, token, { cancelled });
    }
    if (gen !== generation) return;
    if (result === 'live') {
      const readLink = async () =>
        (await facebookApi.getLiveVideo(current.liveVideoId, token).catch(() => null))
          ?.permalinkUrl;
      let link = (await readLink()) ?? current.permalinkUrl;
      if (gen !== generation) return;
      store().patchCurrent({ phase: 'live', message: undefined, permalinkUrl: link });
      // The Share button needs the link; Facebook may add it a little after publishing.
      for (let i = 0; i < 5 && !link; i += 1) {
        await new Promise((r) => setTimeout(r, 5000));
        if (gen !== generation || !store().current) return;
        link = await readLink();
        if (link && gen === generation) store().patchCurrent({ permalinkUrl: link });
      }
    } else if (result === 'cancelled') {
      store().patchCurrent({
        phase: 'waiting',
        message: t('This live was ended or cancelled on Facebook.'),
      });
    } else if (result === 'timeout') {
      store().patchCurrent({
        phase: 'waiting',
        message: t(
          "Facebook hasn't published the live video yet. The video is being sent; check it on Facebook.",
        ),
      });
    }
  } catch (e) {
    if (gen !== generation) return;
    store().patchCurrent({ phase: 'waiting', message: e instanceof Error ? e.message : String(e) });
  }
}

export async function signOutFacebook(): Promise<void> {
  await clearFacebookToken();
  await Promise.all(
    Object.keys(store().events).map((id) =>
      secrets.remove(streamSecret(id)).catch(() => undefined),
    ),
  );
  pages = [];
  useFacebookStore.setState({ declined: [] });
  store().setAccount(null);
  store().setTarget(null);
}
