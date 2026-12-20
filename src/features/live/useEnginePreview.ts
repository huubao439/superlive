import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';

import type { VideoConfig } from '../../engine';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import { videoConfigFor } from '../../stream/quality';
import { startPreviewWatched } from './previewHealth';

/**
 * Starts (or reconfigures) the engine preview whenever the screen is focused or settings change.
 * A camera that hangs or fails to start shows up as a failed preview state (see previewHealth.ts).
 */
export function useEnginePreview(): VideoConfig {
  const quality = useLiveSettingsStore((s) => s.quality);
  const fps = useLiveSettingsStore((s) => s.fps);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  const source = useLiveSettingsStore((s) => s.source);
  const config = useMemo(
    () => videoConfigFor(quality, fps, orientation, source),
    [quality, fps, orientation, source],
  );

  useFocusEffect(
    useCallback(() => {
      void startPreviewWatched(config);
    }, [config]),
  );
  return config;
}
