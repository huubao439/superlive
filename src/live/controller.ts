import { engine } from '../engine';
import { endFacebookBroadcast, startFacebookLive } from '../facebook/controller';
import { getStreamKey, useDestinationStore } from '../store/destinationStore';
import { useFacebookStore } from '../store/facebookStore';
import { useLiveSessionStore } from '../store/liveSessionStore';
import { useLiveTargetStore, type LiveTarget } from '../store/liveTargetStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { endYouTubeBroadcast, startYouTubeEvent } from '../youtube/controller';
import { t } from '../i18n';

/** Starts streaming to the chosen target (stream key, YouTube event or Facebook live video). */
export async function startLive(target: LiveTarget, mode?: 'now' | 'wait'): Promise<void> {
  if (target.kind === 'facebook') {
    // "Go live now" makes the live video here, so the target gets its id.
    target = await startFacebookLive(target, mode);
    useLiveTargetStore.getState().setTarget(target);
  } else await startTarget(target);
  // Remembered until a normal stop, so a live cut short by the app closing can be resumed.
  useLiveSessionStore.getState().begin(target);
}

async function startTarget(target: Exclude<LiveTarget, { kind: 'facebook' }>): Promise<void> {
  switch (target.kind) {
    case 'key': {
      const key = await getStreamKey(target.destinationId);
      if (!key)
        throw new Error(
          t('No stream key saved for "{name}". Edit it and paste the key.', { name: target.name }),
        );
      const dest = useDestinationStore
        .getState()
        .destinations.find((d) => d.id === target.destinationId);
      if (!dest)
        throw new Error(
          t('"{name}" was deleted. Pick another destination.', { name: target.name }),
        );
      await engine.startStream(dest.serverUrl, key);
      return;
    }
    case 'youtube':
      await startYouTubeEvent({
        id: target.broadcastId,
        title: target.title,
        boundStreamId: target.boundStreamId,
      });
      return;
  }
}

/** Stops the stream and ends the platform broadcast (YouTube complete / Facebook end_live_video). */
export async function stopLive(): Promise<void> {
  useLiveSessionStore.getState().end();
  await engine.stopStream();
  if (useYouTubeStore.getState().current) await endYouTubeBroadcast();
  if (useFacebookStore.getState().current) await endFacebookBroadcast();
}

/** A platform broadcast from an earlier stream is still open (needs Retry or End). */
export function hasOpenBroadcast(): boolean {
  return Boolean(useYouTubeStore.getState().current || useFacebookStore.getState().current);
}
