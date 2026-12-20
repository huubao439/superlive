import { useEffect, useRef } from 'react';

import { engine, type OverlayLayer } from '../engine';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useOverlayImageStore } from '../store/overlayImageStore';
import { useOverlayStore } from '../store/overlayStore';
import { buildOverlayLayers, diffLayers } from './layers';

/**
 * Keeps the engine's overlay layers in step with the overlay library and the captured PNGs.
 * Clock ticks only swap images (updateOverlayImage) or board states (updateOverlayBoard); anything
 * else does a full setOverlayLayers.
 */
export function useEngineOverlaySync(): void {
  const groups = useOverlayStore((s) => s.groups);
  const images = useOverlayImageStore((s) => s.images);
  const boards = useOverlayImageStore((s) => s.boards);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  const prev = useRef<OverlayLayer[] | null>(null);

  useEffect(() => {
    const next = buildOverlayLayers(groups, images, orientation, boards);
    const diff = prev.current ? diffLayers(prev.current, next) : ({ kind: 'full' } as const);
    if (diff.kind === 'full') engine.setOverlayLayers(next);
    else if (diff.kind === 'fast') {
      diff.images.forEach((u) => engine.updateOverlayImage(u.id, u.uri));
      diff.boards.forEach((u) => engine.updateOverlayBoard(u.id, u.board));
    }
    prev.current = next;
  }, [groups, images, boards, orientation]);
}
