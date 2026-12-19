import { useEffect, useRef } from 'react';

import { engine, type OverlayLayer } from '../engine';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useOverlayImageStore } from '../store/overlayImageStore';
import { useActivePreset } from '../store/presetStore';
import { buildOverlayLayers, diffLayers } from './layers';

/**
 * Keeps the engine's overlay layers in step with the active preset and the captured PNGs.
 * Clock ticks only swap the scoreboard image (updateOverlayImage); anything else does a full
 * setOverlayLayers.
 */
export function useEngineOverlaySync(): void {
  const preset = useActivePreset();
  const images = useOverlayImageStore((s) => s.images);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  const prev = useRef<OverlayLayer[] | null>(null);

  useEffect(() => {
    const next = buildOverlayLayers(preset, images, orientation);
    const diff = prev.current ? diffLayers(prev.current, next) : ({ kind: 'full' } as const);
    if (diff.kind === 'full') engine.setOverlayLayers(next);
    else if (diff.kind === 'images')
      diff.updates.forEach((u) => engine.updateOverlayImage(u.id, u.uri));
    prev.current = next;
  }, [preset, images, orientation]);
}
