import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { engine, type VideoConfig } from '../../engine';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import { videoConfigFor } from '../../stream/quality';

/** Starts (or reconfigures) the engine preview whenever the screen is focused or settings change. */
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
      engine
        .startPreview(config)
        .catch((e: unknown) => console.warn('[engine] startPreview failed', e));
    }, [config]),
  );
  return config;
}
