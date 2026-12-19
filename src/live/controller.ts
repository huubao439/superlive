import { engine } from '../engine';
import { endFacebookBroadcast, startFacebookLive } from '../facebook/controller';
import { getStreamKey, useDestinationStore } from '../store/destinationStore';
import { useFacebookStore } from '../store/facebookStore';
import type { LiveTarget } from '../store/liveTargetStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { endYouTubeBroadcast, startYouTubeEvent } from '../youtube/controller';

/** Starts streaming to the chosen target (stream key, YouTube event or Facebook live video). */
export async function startLive(target: LiveTarget): Promise<void> {
  switch (target.kind) {
    case 'key': {
      const key = await getStreamKey(target.destinationId);
      if (!key)
        throw new Error(`No stream key saved for "${target.name}". Edit it and paste the key.`);
      const dest = useDestinationStore
        .getState()
        .destinations.find((d) => d.id === target.destinationId);
      if (!dest) throw new Error(`"${target.name}" was deleted. Pick another destination.`);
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
    case 'facebook':
      await startFacebookLive(target.target, { id: target.liveVideoId, title: target.title });
      return;
  }
}

/** Stops the stream and ends the platform broadcast (YouTube complete / Facebook end_live_video). */
export async function stopLive(): Promise<void> {
  await engine.stopStream();
  if (useYouTubeStore.getState().current) await endYouTubeBroadcast();
  if (useFacebookStore.getState().current) await endFacebookBroadcast();
}

/** A platform broadcast from an earlier stream is still open (needs Retry or End). */
export function hasOpenBroadcast(): boolean {
  return Boolean(useYouTubeStore.getState().current || useFacebookStore.getState().current);
}
