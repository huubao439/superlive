/**
 * Web mock of the engine-drawn OTSV scoreboard: team names, scores, clock and the 5 s GOAL
 * animation, on a transparent background. Ported from the OTSV package's scoreboard.js (same
 * coordinates, timings and colours); the iOS engine draws the same board in OtsvBoard.swift.
 *
 * Boards live in a registry keyed by layer id, shared by the module (which feeds them state) and
 * <EnginePreview /> (which draws them into the output canvas every frame).
 */
import type { BoardState } from '../SuperliveEngine.types';

const BOARD_WIDTH = 1504;
const BOARD_HEIGHT = 298;
const GOAL_SECONDS = 5;
const FONT = '"BoardFont", "Avenir Next", "Montserrat", "Segoe UI", Roboto, Arial, sans-serif';
/** The licensed board font is not in the repo; put it here locally (public/ is gitignored). */
const FONT_URL = '/fonts/otsv-board.otf';

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const linear = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
const smooth = (t: number, a: number, b: number) => {
  const x = linear(t, a, b);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

type Layout = {
  awayTip: number;
  width: number;
  center: number;
  homeScoreX: number;
  awayScoreX: number;
  scoreMax: number;
  slide: number;
};

function layoutFor(s: number): Layout {
  const zone = 143 + 82 * s;
  const logoX = 441 + zone;
  const awayTip = logoX + 172 + zone;
  return {
    awayTip,
    width: awayTip + 441,
    center: logoX + 86,
    homeScoreX: (441 + logoX) / 2,
    awayScoreX: (logoX + 172 + awayTip) / 2,
    scoreMax: zone - 5,
    slide: 84 + 64 * s,
  };
}

type Side = 'home' | 'away';

/** The away side uses the same timing as home, mirrored. */
function timeline(t: number, side: Side, width: number) {
  const position = t < 2 ? linear(t, 0.2, 0.9) : 1 - linear(t, 4.36, 4.95);
  const x = -540 + (width + 1060) * position;
  const shift = smooth(t, 0.35, 0.8) - smooth(t, 4.35, 4.8);
  const isHome = side === 'home';
  return {
    isHome,
    sweepX: isHome ? x : width - x,
    logoShift: isHome ? -shift : shift,
    logoTurn: Math.cos(2 * Math.PI * (smooth(t, 0.3, 0.85) - smooth(t, 4.3, 4.85))),
    logoScale: 1 + 0.15 * (smooth(t, 0.3, 0.58) - smooth(t, 0.58, 0.85)),
    scoreScale: 1 + 0.06 * (linear(t, 4.7, 4.8) - linear(t, 4.8, 4.95)),
    frame: clamp(Math.floor(t * 30), 0, 149),
  };
}

// MARK: assets

type Sheet = HTMLImageElement | HTMLCanvasElement;
type Images = { logo: HTMLImageElement; goalHome: Sheet; goalAway: Sheet };
let images: Images | null = null;
let fontRequested = false;
/** Bumped when an image or the font finishes loading, so boards re-measure and redraw. */
let assetsVersion = 0;

/** Metro on web hands back an asset as a URL string, an { uri } object or a module default. */
function assetUrl(mod: unknown): string {
  if (typeof mod === 'string') return mod;
  if (mod && typeof mod === 'object') {
    const o = mod as { uri?: unknown; default?: unknown };
    if (typeof o.uri === 'string') return o.uri;
    if (o.default !== undefined) return assetUrl(o.default);
  }
  return '';
}

function loadImage(mod: unknown): HTMLImageElement {
  const img = new Image();
  img.addEventListener('load', () => {
    assetsVersion++;
  });
  img.src = typeof mod === 'string' ? mod : assetUrl(mod);
  return img;
}

/**
 * The GOAL artwork is pink (home) / red (away). It is kept as brightness only, lifted so the panel
 * sits near mid grey; the painter blends it over the scoring team's colour (hard light), so the
 * panel takes the team colour while the white GOAL text and the ball stay white. Same as Swift.
 */
function greyForTint(img: HTMLImageElement, done: (grey: HTMLCanvasElement) => void) {
  img.addEventListener('load', () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = data.data;
    const n = px.length / 4;
    const lum = new Uint8ClampedArray(n);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const v =
        0.299 * (px[i * 4] ?? 0) + 0.587 * (px[i * 4 + 1] ?? 0) + 0.114 * (px[i * 4 + 2] ?? 0);
      lum[i] = v;
      if (i % 7 === 0) total += v;
    }
    const mean = total / Math.ceil(n / 7) / 255;
    const gain = clamp(0.5 / Math.max(mean, 0.01), 1, 2.2);
    for (let i = 0; i < n; i++) {
      const v = Math.min(255, Math.floor((lum[i] ?? 0) * gain));
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
    }
    ctx.putImageData(data, 0, 0);
    done(canvas);
    assetsVersion++;
  });
}

const sheetReady = (sheet: Sheet) => sheet instanceof HTMLCanvasElement;
const sheetSize = (sheet: Sheet) =>
  sheet instanceof HTMLCanvasElement
    ? { w: sheet.width, h: sheet.height }
    : { w: sheet.naturalWidth, h: sheet.naturalHeight };

/** Custom middle logos by URI. */
const logos = new Map<string, HTMLImageElement>();
function customLogo(uri: string | undefined): HTMLImageElement | null {
  if (!uri) return null;
  let img = logos.get(uri);
  if (!img) {
    if (logos.size > 8) logos.clear();
    img = loadImage(uri);
    logos.set(uri, img);
  }
  return img.naturalWidth ? img : null;
}

/** Each channel of "#rrggbb" times `factor`, or moved `toWhite` of the way to white. */
function shade(hex: string, factor: number, toWhite = 0): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const v = m?.[1] ? parseInt(m[1], 16) : 0xbb0e68;
  const ch = (shift: number) => {
    const c = ((v >> shift) & 0xff) * factor;
    return Math.round(c + (255 - c) * toWhite);
  };
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function assets(): Images {
  if (!images) {
    const set: Images = {
      logo: loadImage(require('../../ios/OTSV/otsv-logo.png')),
      goalHome: loadImage(require('../../ios/OTSV/otsv-goal-home.jpg')),
      goalAway: loadImage(require('../../ios/OTSV/otsv-goal-away.jpg')),
    };
    greyForTint(set.goalHome as HTMLImageElement, (grey) => (set.goalHome = grey));
    greyForTint(set.goalAway as HTMLImageElement, (grey) => (set.goalAway = grey));
    images = set;
  }
  if (!fontRequested && typeof FontFace !== 'undefined' && typeof document !== 'undefined') {
    fontRequested = true;
    const face = new FontFace('BoardFont', `url("${FONT_URL}")`, { weight: 'bold' });
    face
      .load()
      .then((f) => {
        document.fonts.add(f);
        assetsVersion++;
      })
      .catch(() => undefined); // no local font file: the fallbacks in FONT are used
  }
  return images;
}

function whenLoaded(img: HTMLImageElement): Promise<void> {
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener('load', () => resolve(), { once: true });
    img.addEventListener('error', () => resolve(), { once: true });
  });
}

// MARK: board

export class OtsvBoard {
  state: BoardState;
  private goal: { side: Side; startedAt: number; oldScore: number } | null = null;
  private stretch = 0;
  private last = 0;
  private capRatio = 0.7;
  private measuredVersion = -1;

  constructor(state: BoardState) {
    this.state = { ...state };
    assets();
  }

  /** New totals: a higher score plays the GOAL animation, a lower one cancels it. */
  update(next: BoardState, now: number): void {
    for (const side of ['home', 'away'] as const) {
      const old = this.state[side];
      const score = clamp(Math.trunc(next[side]) || 0, 0, 99);
      if (score > old && next.effects) this.startGoal(side, old, now);
      else if (score < old && this.goal?.side === side) this.goal = null;
    }
    this.state = { ...next };
  }

  /** The side whose GOAL animation is running, if any. */
  get goalSide(): Side | null {
    return this.goal?.side ?? null;
  }

  private startGoal(side: Side, oldScore: number, now: number) {
    const sheet = assets()[side === 'home' ? 'goalHome' : 'goalAway'];
    if (this.goal || !sheetReady(sheet)) return;
    this.goal = { side, startedAt: now, oldScore };
  }

  /** Draws the board into the box (x, y, w) of `ctx`; the height follows the design aspect. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, now: number): void {
    const step = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    let t: number | null = null;
    const scores = { home: this.state.home, away: this.state.away };
    if (this.goal) {
      t = Math.max(0, (now - this.goal.startedAt) / 1000);
      if (t >= GOAL_SECONDS) {
        this.goal = null;
        t = null;
      } else if (t < 1) scores[this.goal.side] = this.goal.oldScore; // new number only at the end
    }
    const target = Math.max(scores.home, scores.away) > 9 ? 1 : 0;
    this.stretch =
      target > this.stretch
        ? Math.min(this.stretch + step / 0.4, 1)
        : Math.max(this.stretch - step / 0.4, target);
    if (step === 0) this.stretch = target;

    if (this.measuredVersion !== assetsVersion) {
      this.measuredVersion = assetsVersion;
      ctx.save();
      ctx.font = `bold 1000px ${FONT}`;
      this.capRatio = ctx.measureText('H').actualBoundingBoxAscent / 1000 || 0.7;
      ctx.restore();
    }

    const scale = w / BOARD_WIDTH;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = 'high';
    const s = this.stretch;
    new Painter(ctx, this.state, this.capRatio, assets()).board(
      scores,
      layoutFor(s * s * (3 - 2 * s)),
      t === null || !this.goal ? null : { t, side: this.goal.side },
    );
    ctx.restore();
  }
}

class Painter {
  constructor(
    private c: CanvasRenderingContext2D,
    private s: BoardState,
    private capRatio: number,
    private img: Images,
  ) {}

  private setFont(size: number) {
    this.c.font = `bold ${size}px ${FONT}`;
  }

  private text(value: string, x: number, y: number, cap: number, maxWidth: number, color = '#fff') {
    const c = this.c;
    let size = cap / this.capRatio;
    this.setFont(size);
    const full = c.measureText(value).width;
    if (full > maxWidth) {
      size *= maxWidth / full;
      this.setFont(size);
    }
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillText(value, x, y + (size * this.capRatio) / 2);
  }

  private polygon(color: string, points: [number, number][]) {
    const c = this.c;
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath();
    c.fill();
  }

  private roundedPath(x: number, y: number, w: number, h: number, top: number, bottom: number) {
    const c = this.c;
    c.beginPath();
    c.moveTo(x + top, y);
    c.arcTo(x + w, y, x + w, y + h, top);
    c.arcTo(x + w, y + h, x, y + h, bottom);
    c.arcTo(x, y + h, x, y, bottom);
    c.arcTo(x, y, x + w, y, top);
    c.closePath();
  }

  private clipBar(L: Layout) {
    this.roundedPath(0, 44, L.width, 135, 22, 0);
    this.c.clip();
  }

  private bar(L: Layout) {
    const c = this.c;
    const s = this.s;
    const t = L.awayTip;
    const g = c.createLinearGradient(370, 0, t + 70, 0);
    g.addColorStop(0.12, '#000');
    g.addColorStop(0.5, '#6e6e78');
    g.addColorStop(0.88, '#001437');
    c.fillStyle = g;
    c.fillRect(370, 44, t - 300, 135);
    this.polygon(s.homeColor, [
      [0, 179],
      [0, 44],
      [381, 44],
      [441, 111],
      [381, 111],
      [441, 179],
    ]);
    this.polygon(s.awayColor, [
      [L.width, 179],
      [L.width, 44],
      [t + 60, 44],
      [t, 111],
      [t + 60, 111],
      [t, 179],
    ]);
    this.text(s.homeName, 187, 111, 90, 320);
    this.text(s.awayName, L.width - 190, 111, 90, 330, s.awayTextColor);
  }

  private clock(L: Layout) {
    const c = this.c;
    c.fillStyle = shade(this.s.homeColor, 0.5); // darker team 1 colour (default: OTSV maroon)
    this.roundedPath(L.center - 242, 179, 484, 118, 0, 20);
    c.fill();
    // Every digit gets a cell of the same width so the clock never jitters sideways.
    this.setFont(62 / this.capRatio);
    const cell = Math.max(...[...'0123456789'].map((d) => c.measureText(d).width));
    const parts = [...this.s.clock].map(
      (ch) => [ch, /\d/.test(ch) ? cell : c.measureText(ch).width] as const,
    );
    let x = L.center - parts.reduce((sum, p) => sum + p[1], 0) / 2;
    for (const [ch, w] of parts) {
      this.text(ch, x + w / 2, 249, 62, 999);
      x += w;
    }
  }

  private logo(x: number) {
    const img = customLogo(this.s.logoUri) ?? this.img.logo;
    if (img.naturalWidth) this.c.drawImage(img, x - 86, 25, 172, 172);
  }

  private scaledAt(x: number, y: number, sx: number, sy: number, draw: () => void) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.scale(Math.abs(sx) < 0.02 ? 0.02 : sx, sy);
    c.translate(-x, -y);
    draw();
    c.restore();
  }

  private sweep(x: number, L: Layout, color: string) {
    const c = this.c;
    const g = c.createLinearGradient(x - 500, 0, x + 500, 0);
    for (const [at, a] of [
      [0, 0],
      [0.15, 0.6],
      [0.3, 1],
      [0.7, 1],
      [0.85, 0.6],
      [1, 0],
    ] as const) {
      g.addColorStop(at, color.replace('rgb(', 'rgba(').replace(')', `,${a})`));
    }
    g.addColorStop(0.5, '#fff');
    c.fillStyle = g;
    const left = Math.max(0, x - 500);
    const right = Math.min(L.width, x + 500);
    if (right > left) c.fillRect(left, 44, right - left, 135);
  }

  board(scores: { home: number; away: number }, L: Layout, goal: { t: number; side: Side } | null) {
    const c = this.c;
    const homeScore = () => this.text(String(scores.home), L.homeScoreX, 111, 120, L.scoreMax);
    const awayScore = () => this.text(String(scores.away), L.awayScoreX, 111, 120, L.scoreMax);
    if (!goal) {
      c.save();
      this.clipBar(L);
      this.bar(L);
      homeScore();
      awayScore();
      c.restore();
      this.clock(L);
      this.logo(L.center);
      return;
    }
    const T = timeline(goal.t, goal.side, L.width);
    const team = T.isHome ? this.s.homeColor : this.s.awayColor;
    const logoX = L.center + L.slide * T.logoShift;
    const left = T.isHome ? logoX : Math.max(T.sweepX, 0);
    const right = T.isHome ? Math.min(T.sweepX, L.width) : logoX;

    c.save();
    this.clipBar(L);
    this.bar(L);
    const scoreX = T.isHome ? L.homeScoreX : L.awayScoreX;
    if (T.isHome ? T.sweepX < scoreX : T.sweepX > scoreX) {
      this.scaledAt(scoreX, 111, T.scoreScale, T.scoreScale, T.isHome ? homeScore : awayScore);
    }
    (T.isHome ? awayScore : homeScore)();
    if (right - left > 2) {
      // Sprite sheet: 150 frames, 10 columns x 15 rows, 30 frames per second.
      const sheet = T.isHome ? this.img.goalHome : this.img.goalAway;
      const size = sheetSize(sheet);
      const w = size.w / 10;
      const h = size.h / 15;
      const drawX = T.isHome ? logoX : logoX - 900;
      c.save();
      c.beginPath();
      c.rect(left, 44, right - left, 135);
      c.clip();
      c.fillStyle = team;
      c.fillRect(drawX, 44, 900, 135);
      c.globalCompositeOperation = 'hard-light';
      c.drawImage(
        sheet,
        (T.frame % 10) * w,
        Math.floor(T.frame / 10) * h,
        w,
        h,
        drawX,
        44,
        900,
        135,
      );
      c.restore();
    }
    this.sweep(T.sweepX, L, shade(team, 1, 0.3));
    c.restore();
    this.clock(L);
    this.scaledAt(logoX, 111, T.logoScale * T.logoTurn, T.logoScale, () => this.logo(logoX));
  }
}

// MARK: registry

const boards = new Map<string, OtsvBoard>();

/** Creates (no animation) or updates (may animate) the board of a layer. */
export function syncBoard(id: string, state: BoardState, now = performance.now()): OtsvBoard {
  const existing = boards.get(id);
  if (existing) {
    existing.update(state, now);
    return existing;
  }
  const board = new OtsvBoard(state);
  boards.set(id, board);
  return board;
}

export function getBoard(id: string): OtsvBoard | undefined {
  return boards.get(id);
}

/** Forgets boards whose layers are gone. */
export function keepBoards(ids: Set<string>): void {
  for (const id of boards.keys()) if (!ids.has(id)) boards.delete(id);
}

/** A board at rest, as a PNG data URI `width` pixels wide (editor previews, thumbnails). */
export async function renderBoardDataUri(state: BoardState, width: number): Promise<string> {
  const a = assets();
  const custom = state.logoUri ? (customLogo(state.logoUri), logos.get(state.logoUri)) : undefined;
  await Promise.all([whenLoaded(a.logo), custom && whenLoaded(custom), document.fonts?.ready]);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round((width * BOARD_HEIGHT) / BOARD_WIDTH));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  new OtsvBoard(state).draw(ctx, 0, 0, canvas.width, performance.now());
  return canvas.toDataURL('image/png');
}
