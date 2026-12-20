export type Size = { w: number; h: number };

/**
 * Where the video frame sits inside the preview: the engine shows the whole frame, letterboxed
 * (aspect fit). Returns the tap as 0…1 of the frame, or null outside it.
 */
export function framePoint(
  view: Size,
  aspect: number,
  x: number,
  y: number,
): { x: number; y: number } | null {
  if (view.w <= 0 || view.h <= 0) return null;
  const fw = Math.min(view.w, view.h * aspect);
  const fh = fw / aspect;
  const left = (view.w - fw) / 2;
  const top = (view.h - fh) / 2;
  const fx = (x - left) / fw;
  const fy = (y - top) / fh;
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  return { x: fx, y: fy };
}
