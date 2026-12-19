const BARS = ['#C0C0C0', '#C0C000', '#00C0C0', '#00C000', '#C000C0', '#C00000', '#0000C0'];

/**
 * Moving test card with a clock, so overlays and stream stability can be checked without a
 * camera. The bouncing box and the milliseconds make dropped or frozen frames obvious.
 */
export function drawTestPattern(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const barH = H * 0.66;
  const barW = W / BARS.length;
  BARS.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(i * barW), 0, Math.ceil(barW), barH);
  });
  ctx.fillStyle = '#101010';
  ctx.fillRect(0, barH, W, H - barH);

  // Bouncing box (period 4 s horizontally, 3 s vertically).
  const size = H * 0.12;
  const px = triangle(t / 4000) * (W - size);
  const py = triangle(t / 3000) * (H - size);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(px, py, size, size);

  const now = new Date();
  const clock =
    now.toLocaleTimeString([], { hour12: false }) +
    '.' +
    String(now.getMilliseconds()).padStart(3, '0');
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(W * 0.25, H * 0.72, W * 0.5, H * 0.2);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(H * 0.09)}px monospace`;
  ctx.fillText(clock, W / 2, H * 0.8);
  ctx.font = `${Math.round(H * 0.035)}px sans-serif`;
  ctx.fillText('SuperLive test card', W / 2, H * 0.885);
  ctx.textBaseline = 'alphabetic';
}

/** 0→1→0 triangle wave. */
function triangle(phase: number): number {
  const p = phase % 1;
  return p < 0.5 ? p * 2 : 2 - p * 2;
}
