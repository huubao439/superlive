import type { LayerLayout, Overlay } from './types';

export type Orientation = 'landscape' | 'portrait';
export type Size = { w: number; h: number };
/** Fractions (0..1) of the output frame. */
export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Reference frame for overlay pixel sizes. Overlays are designed in 1080p pixels whatever the
 * output resolution; the engine scales the PNGs to the real frame.
 */
export const FRAME: Record<Orientation, Size> = {
  landscape: { w: 1920, h: 1080 },
  portrait: { w: 1080, h: 1920 },
};

/** Title-safe area: 5% margin on each side of the 16:9 frame. */
export const SAFE_MARGIN = 0.05;
/** Snap distance as a fraction of the frame. */
export const SNAP_THRESHOLD = 0.015;
export const MIN_SCALE = 0.2;
export const MAX_SCALE = 4;

/** An overlay's natural PNG size on a 1080p frame, used before its first capture exists. */
export function estimatedSize(o: Overlay): Size {
  switch (o.kind) {
    case 'scoreboard':
      if (o.style === 'otsv') return { w: 752, h: 149 }; // OTSV_SIZE (otsv.ts)
      if (o.style === 'classic') return { w: 540, h: 97 };
      return o.style === 'centered' ? { w: 1000, h: 150 } : { w: 640, h: 108 };
    case 'html':
    case 'web':
      return { w: o.width, h: o.height };
    case 'image':
      return { w: o.w, h: o.h };
    case 'banner':
      return { w: 1100, h: 150 };
    case 'ticker':
      return { w: 1400, h: 56 };
  }
}

export function layerRect(layout: LayerLayout, natural: Size, orientation: Orientation): Rect {
  const frame = FRAME[orientation];
  const h = (natural.h * layout.scale) / frame.h;
  const w = layout.widthFrac ?? (natural.w * layout.scale) / frame.w;
  return { x: layout.x, y: layout.y, w, h };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Keeps the whole layer inside the frame (if it fits). */
export function clampPosition(
  x: number,
  y: number,
  w: number,
  h: number,
): { x: number; y: number } {
  return { x: clamp(x, 0, Math.max(0, 1 - w)), y: clamp(y, 0, Math.max(0, 1 - h)) };
}

export type SnapResult = { x: number; y: number; guidesX: number[]; guidesY: number[] };

/**
 * Snaps a layer's edges to the safe-area edges and its centre to the frame centre when within
 * `threshold`. Returns the guide lines that matched so the editor can draw them.
 */
export function snapPosition(
  x: number,
  y: number,
  w: number,
  h: number,
  threshold = SNAP_THRESHOLD,
): SnapResult {
  const sx = snapAxis(x, w, threshold);
  const sy = snapAxis(y, h, threshold);
  const c = clampPosition(sx.pos, sy.pos, w, h);
  return { x: c.x, y: c.y, guidesX: sx.guides, guidesY: sy.guides };
}

function snapAxis(pos: number, size: number, threshold: number): { pos: number; guides: number[] } {
  // Candidate: [where the layer would move to, the guide line it aligns with]
  const candidates: [number, number][] = [
    [0, 0],
    [1 - size, 1],
    [SAFE_MARGIN, SAFE_MARGIN],
    [1 - SAFE_MARGIN - size, 1 - SAFE_MARGIN],
    [0.5 - size / 2, 0.5],
  ];
  let best: [number, number] | null = null;
  let bestDist = threshold;
  for (const c of candidates) {
    const d = Math.abs(pos - c[0]);
    if (d <= bestDist) {
      best = c;
      bestDist = d;
    }
  }
  return best ? { pos: best[0], guides: [best[1]] } : { pos, guides: [] };
}

export type Anchor = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br' | 'center';

/** Position for a layer of size w×h placed at an anchor inside the safe area. */
export function anchorPosition(anchor: Anchor, w: number, h: number): { x: number; y: number } {
  const left = SAFE_MARGIN;
  const right = 1 - SAFE_MARGIN - w;
  const midX = 0.5 - w / 2;
  const top = SAFE_MARGIN;
  const bottom = 1 - SAFE_MARGIN - h;
  const midY = 0.5 - h / 2;
  const pos: Record<Anchor, { x: number; y: number }> = {
    tl: { x: left, y: top },
    tc: { x: midX, y: top },
    tr: { x: right, y: top },
    bl: { x: left, y: bottom },
    bc: { x: midX, y: bottom },
    br: { x: right, y: bottom },
    center: { x: midX, y: midY },
  };
  const p = pos[anchor];
  return clampPosition(p.x, p.y, w, h);
}

export function clampScale(scale: number): number {
  return clamp(scale, MIN_SCALE, MAX_SCALE);
}
