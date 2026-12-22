import { engine, type VideoConfig } from '../../engine';
import { useEngineStore } from '../../store/engineStore';
import { mark, t } from '../../i18n';

/** How long the camera may take to start before the live screen offers "Restart camera". */
export const PREVIEW_TIMEOUT_MS = 10_000;

/** Sent by the engine's watchdog (onPreviewStatus); the live screen translates them. */
export const ENGINE_PREVIEW_MESSAGES = [
  mark('The camera froze. Restarting it…'),
  mark('The camera stopped. Tap Restart camera, or close and reopen the app.'),
];

/** Resolves true when `work` finished in time, false on timeout; rejects when it fails. */
export function finishesWithin(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(false), ms);
    work.then(
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

/**
 * Starts the preview. A camera that had failed gets a full restart instead, so leaving the live
 * screen and coming back is enough. A start that hangs is restarted once by itself; if that fails
 * too, the live screen shows "Restart camera". A late success clears it again.
 */
export async function startPreviewWatched(config: VideoConfig): Promise<void> {
  const { preview, setPreview } = useEngineStore.getState();
  if (preview.state === 'failed') return restartCamera(config);
  const work = engine.startPreview(config);
  try {
    if (!(await finishesWithin(work, PREVIEW_TIMEOUT_MS))) {
      await restartCamera(config);
      await work;
      if (useEngineStore.getState().preview.state === 'failed') setPreview({ state: 'ok' });
    }
  } catch (e) {
    console.warn('[engine] startPreview failed', e);
    setPreview({
      state: 'failed',
      message: t('The camera did not start: {reason}', {
        reason: e instanceof Error ? e.message : String(e),
      }),
    });
  }
}

/** "Restart camera": a clean camera restart, then the preview with the current settings. */
export async function restartCamera(config: VideoConfig): Promise<void> {
  const { setPreview } = useEngineStore.getState();
  setPreview({ state: 'restarting', message: t('Restarting the camera…') });
  try {
    const restarted = await finishesWithin(engine.restartPreview(), PREVIEW_TIMEOUT_MS);
    const started =
      restarted && (await finishesWithin(engine.startPreview(config), PREVIEW_TIMEOUT_MS));
    setPreview(
      started
        ? { state: 'ok' }
        : {
            state: 'failed',
            message: t(
              'The camera is still not responding. Close the app fully and open it again.',
            ),
          },
    );
  } catch (e) {
    setPreview({
      state: 'failed',
      message: t('Could not restart the camera: {reason}', {
        reason: e instanceof Error ? e.message : String(e),
      }),
    });
  }
}
