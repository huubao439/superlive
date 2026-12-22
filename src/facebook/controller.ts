import { engine } from '../engine';
import { useFacebookStore } from '../store/facebookStore';
import {
  createFacebookApi,
  FacebookError,
  splitStreamUrl,
  type FacebookLiveVideo,
  type FacebookPage,
  type FacebookPrivacy,
  type FacebookTarget,
} from './api';
import { endFacebookLive, ensureFacebookLive } from './session';
import { clearFacebookToken, getFacebookToken } from './tokens';
import { t } from '../i18n';
import { uploadFile } from '../lib/uploadFile';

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
  pages = await facebookApi.getPages().catch(() => []);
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

/**
 * Live videos created in this session, per profile/Page id. Facebook's list of a profile's live
 * videos can leave out ones the app just made (it needs more than the permissions we ask for), so
 * these are looked up one by one and added when the list misses them. Memory only.
 */
const created = new Map<string, Set<string>>();

export async function listFacebookEvents(target: FacebookTarget): Promise<FacebookLiveVideo[]> {
  const { events } = store();
  // Facebook's list may leave out the planned time and never has the event: use what we kept.
  return (await readList(target)).map((v) => ({
    ...v,
    plannedStartTime: v.plannedStartTime ?? events[v.id]?.startsAt,
    eventId: v.eventId ?? events[v.id]?.eventId,
  }));
}

async function readList(target: FacebookTarget): Promise<FacebookLiveVideo[]> {
  const token = await tokenFor(target);
  const list = await facebookApi.listLiveVideos(target.id, token);
  const ids = created.get(target.id);
  if (!ids?.size) return list;
  const missing = [...ids].filter((id) => !list.some((v) => v.id === id));
  const extra = await Promise.all(
    missing.map(async (id) => {
      try {
        const v = await facebookApi.getLiveVideo(id, token);
        if (v.status === 'VOD') ids.delete(id);
        return v.status === 'VOD' ? null : v;
      } catch {
        ids.delete(id); // deleted on Facebook, or no longer readable
        return null;
      }
    }),
  );
  return [...extra.filter((v): v is FacebookLiveVideo => v !== null).reverse(), ...list];
}

/**
 * Creates the live video. A scheduled one on a Page can have a cover picture; if Facebook refuses
 * the picture the event is still created and `coverError` says why.
 */
export async function createFacebookEvent(
  target: FacebookTarget,
  opts: {
    title: string;
    description?: string;
    privacy?: FacebookPrivacy;
    scheduledAt?: number;
    coverUri?: string;
  },
): Promise<FacebookLiveVideo & { coverError?: string }> {
  const { coverUri, ...details } = opts;
  const token = await tokenFor(target);
  let video: FacebookLiveVideo | null = null;
  let coverError: string | undefined;
  if (coverUri && opts.scheduledAt && token) {
    let coverUrl: string | undefined;
    try {
      coverUrl = await facebookApi.uploadPicture(target.id, await uploadFile(coverUri), token);
    } catch (e) {
      coverError = e instanceof Error ? e.message : String(e);
    }
    if (coverUrl) {
      try {
        video = await facebookApi.createLiveVideo(target, { ...details, coverUrl }, token);
      } catch (e) {
        // Only when Facebook answered: after a lost connection the event may exist already.
        if (!(e instanceof FacebookError)) throw e;
        coverError = e.message;
      }
    }
  }
  video ??= await facebookApi.createLiveVideo(target, details, token);
  if (opts.scheduledAt) {
    store().rememberEvent(video.id, { eventId: video.eventId, startsAt: opts.scheduledAt });
  }
  if (!created.has(target.id)) created.set(target.id, new Set());
  created.get(target.id)!.add(video.id);
  return { ...video, coverError };
}

export async function deleteFacebookEvent(target: FacebookTarget, id: string): Promise<void> {
  await facebookApi.deleteLiveVideo(id, await tokenFor(target));
  created.get(target.id)?.delete(id);
  store().forgetEvent(id);
}

/** Streams to a live video and publishes it once Facebook receives the video. */
export async function startFacebookLive(
  target: FacebookTarget,
  video: Pick<FacebookLiveVideo, 'id' | 'title'>,
): Promise<void> {
  const open = store().current;
  if (open && open.liveVideoId !== video.id) {
    throw new Error(
      t(
        'Another Facebook live video from an earlier stream is still open. End it from the Live screen first.',
      ),
    );
  }
  const token = await tokenFor(target);
  // Read the address fresh: it is only valid for this live video.
  const fresh = await facebookApi.getLiveVideo(video.id, token);
  if (!fresh.secureStreamUrl)
    throw new Error(t('Facebook did not return a stream address for this live video.'));
  ingest = splitStreamUrl(fresh.secureStreamUrl);
  store().setCurrent({
    liveVideoId: video.id,
    target,
    title: video.title || fresh.title,
    permalinkUrl: fresh.permalinkUrl,
    phase: 'starting',
  });
  try {
    await engine.startStream(ingest.server, ingest.key);
  } catch (e) {
    store().setCurrent(null);
    ingest = null;
    throw e;
  }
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
    // Give Facebook a moment to receive the first video before publishing.
    await new Promise((r) => setTimeout(r, 3000));
    const result = await ensureFacebookLive(facebookApi, current.liveVideoId, token, {
      cancelled: () => gen !== generation || !store().current,
    });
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
  pages = [];
  created.clear();
  store().setAccount(null);
  store().setTarget(null);
}
