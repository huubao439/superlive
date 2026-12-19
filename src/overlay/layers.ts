import type { OverlayLayer } from '../engine';
import { layerRect, type Orientation, type Size } from './geometry';
import { LAYER_IDS, type LayerId, type OverlayPreset } from './types';

export type LayerImage = { uri: string } & Size;
export type LayerImages = Partial<Record<LayerId, LayerImage>>;

/** Converts the preset layout + captured PNGs into the engine's layer list. */
export function buildOverlayLayers(
  preset: OverlayPreset,
  images: LayerImages,
  orientation: Orientation,
): OverlayLayer[] {
  const layers: OverlayLayer[] = [];
  LAYER_IDS.forEach((id, index) => {
    const img = images[id];
    if (!img) return;
    const layout = preset.layout[id];
    const rect = layerRect(layout, img, orientation);
    const layer: OverlayLayer = {
      id,
      uri: img.uri,
      ...rect,
      visible: layout.visible,
      zIndex: index + 1,
    };
    if (id === 'ticker') layer.scroll = { speed: preset.ticker.speed };
    layers.push(layer);
  });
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
