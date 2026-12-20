import type { OverlayLayer } from '../engine';
import { layerRect, type Orientation, type Size } from './geometry';
import { usedVariables } from './html/variables';
import type { OverlayGroup } from './types';

export type LayerImage = { uri: string } & Size;
/** Latest captured PNG per overlay item id. */
export type LayerImages = Record<string, LayerImage | undefined>;

/**
 * Converts the overlay library + captured PNGs into the engine's layer list (bottom to top): one
 * layer per item, on air only while both its overlay (group) and the item itself are shown.
 */
export function buildOverlayLayers(
  groups: OverlayGroup[],
  images: LayerImages,
  orientation: Orientation,
): OverlayLayer[] {
  const layers: OverlayLayer[] = [];
  groups.forEach((g) =>
    g.items.forEach((o) => {
      const img = images[o.id];
      if (!img) return;
      const rect = layerRect(o.layout, img, orientation);
      const layer: OverlayLayer = {
        id: o.id,
        uri: img.uri,
        ...rect,
        visible: g.visible && o.visible,
        zIndex: layers.length + 1,
      };
      if (o.kind === 'ticker') layer.scroll = { speed: o.speed };
      layers.push(layer);
    }),
  );
  return layers;
}

export type LayerDiff =
  { kind: 'none' } | { kind: 'images'; updates: { id: string; uri: string }[] } | { kind: 'full' };

/**
 * Decides how to push a new layer list to the engine. If only images changed (e.g. the
 * scoreboard clock ticked) the fast path `updateOverlayImage` is used; any change in geometry,
 * visibility, order or the set of layers needs a full `setOverlayLayers`.
 */
export function diffLayers(prev: OverlayLayer[], next: OverlayLayer[]): LayerDiff {
  if (prev.length !== next.length) return { kind: 'full' };
  const updates: { id: string; uri: string }[] = [];
  for (let i = 0; i < next.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (!a || !b) return { kind: 'full' };
    if (
      a.id !== b.id ||
      a.x !== b.x ||
      a.y !== b.y ||
      a.w !== b.w ||
      a.h !== b.h ||
      a.visible !== b.visible ||
      a.zIndex !== b.zIndex ||
      a.scroll?.speed !== b.scroll?.speed
    ) {
      return { kind: 'full' };
    }
    if (a.uri !== b.uri) updates.push({ id: b.id, uri: b.uri });
  }
  return updates.length ? { kind: 'images', updates } : { kind: 'none' };
}

const SCORE_VARIABLES = new Set(['homeScore', 'awayScore', 'clock', 'extraTime', 'period']);

/**
 * Whether the stream shows a score or clock right now: an on-air overlay holds a shown scoreboard,
 * or an HTML item that uses score / clock placeholders. The live screen shows its clock and score
 * buttons only then.
 */
export function scoreOnAir(groups: OverlayGroup[]): boolean {
  return groups.some(
    (g) =>
      g.visible &&
      g.items.some(
        (o) =>
          o.visible &&
          (o.kind === 'scoreboard' ||
            (o.kind === 'html' && usedVariables(o.html).some((v) => SCORE_VARIABLES.has(v)))),
      ),
  );
}
