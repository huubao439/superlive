import type { BoardState, OverlayLayer } from '../engine';
import { layerRect, type Orientation, type Size } from './geometry';
import { usedVariables } from './html/variables';
import { isOtsv, OTSV_SIZE, sameBoard } from './otsv';
import type { OverlayGroup } from './types';

export type LayerImage = { uri: string } & Size;
/** Latest captured PNG per overlay item id. */
export type LayerImages = Record<string, LayerImage | undefined>;
/** Live state of engine-drawn scoreboards per item id. */
export type LayerBoards = Record<string, BoardState | undefined>;

/**
 * Converts the overlay library + captured PNGs into the engine's layer list (bottom to top): one
 * layer per item, on air only while both its overlay (group) and the item itself are shown.
 * An OTSV scoreboard carries its live state (`board`): the engine draws it, GOAL animation and all.
 */
export function buildOverlayLayers(
  groups: OverlayGroup[],
  images: LayerImages,
  orientation: Orientation,
  boards: LayerBoards = {},
): OverlayLayer[] {
  const layers: OverlayLayer[] = [];
  groups.forEach((g) =>
    g.items.forEach((o) => {
      const board = isOtsv(o) ? boards[o.id] : undefined;
      const img = board ? { uri: images[o.id]?.uri ?? '', ...OTSV_SIZE } : images[o.id];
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
      if (board) layer.board = board;
      layers.push(layer);
    }),
  );
  return layers;
}

export type LayerDiff =
  | { kind: 'none' }
  | {
      kind: 'fast';
      images: { id: string; uri: string }[];
      boards: { id: string; board: BoardState }[];
    }
  | { kind: 'full' };

/**
 * Decides how to push a new layer list to the engine. If only images or board states changed
 * (e.g. the clock ticked, a goal) the fast paths `updateOverlayImage` / `updateOverlayBoard` are
 * used; any change in geometry, visibility, order or the set of layers needs a full
 * `setOverlayLayers`. A board layer's picture is only for the editor, so it never goes to the engine.
 */
export function diffLayers(prev: OverlayLayer[], next: OverlayLayer[]): LayerDiff {
  if (prev.length !== next.length) return { kind: 'full' };
  const images: { id: string; uri: string }[] = [];
  const boards: { id: string; board: BoardState }[] = [];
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
      a.scroll?.speed !== b.scroll?.speed ||
      !a.board !== !b.board
    ) {
      return { kind: 'full' };
    }
    if (b.board) {
      if (!sameBoard(a.board, b.board)) boards.push({ id: b.id, board: b.board });
    } else if (a.uri !== b.uri) images.push({ id: b.id, uri: b.uri });
  }
  return images.length || boards.length ? { kind: 'fast', images, boards } : { kind: 'none' };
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
