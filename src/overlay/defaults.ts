import { newId } from '../lib/id';
import { HTML_TEMPLATES, type HtmlTemplate } from './html/templates';
import { DEFAULT_OTSV } from './otsv';
import type {
  BannerOverlay,
  HtmlOverlay,
  ImageOverlay,
  MatchSetup,
  Overlay,
  OverlayGroup,
  OverlayKind,
  ScoreboardColors,
  ScoreboardOverlay,
  ScoreboardStyle,
  TickerOverlay,
  WebOverlay,
} from './types';

export const DEFAULT_SETUP: MatchSetup = {
  tournament: 'OTSV League',
  halfLengthMin: 45,
  home: { name: 'OTSV FC', code: 'OTSV', color: '#E4007C', logoUri: null },
  away: { name: 'Dưỡng Sinh', code: 'DEC', color: '#FFD60A', logoUri: null },
};

/** The classic scoreboard's out-of-the-box colours: white and yellow team boxes, navy score box. */
export const DEFAULT_SCOREBOARD_COLORS: ScoreboardColors = {
  homeBg: '#FFFFFF',
  homeText: '#E4007C',
  awayBg: '#FFD60A',
  awayText: '#000000',
  scoreText: '#FFFFFF',
  scoreBg: '#0B1A3A',
  clockText: '#000000',
  clockBg: '#FFD60A',
};

const base = (name: string) => ({
  id: newId(),
  name,
  visible: true, // items show inside their overlay; the overlay itself starts off air
  locked: false,
  updatedAt: Date.now(),
});

export function createScoreboard(
  name = 'Scoreboard',
  style: ScoreboardStyle = 'classic',
): ScoreboardOverlay {
  return {
    ...base(name),
    kind: 'scoreboard',
    style,
    colors: { ...DEFAULT_SCOREBOARD_COLORS },
    brandLogoUri: null,
    ...(style === 'otsv' ? { otsv: { ...DEFAULT_OTSV } } : null),
    layout: { x: 0.05, y: 0.05, scale: 1 },
  };
}

export function createHtml(template: HtmlTemplate = HTML_TEMPLATES[0]!): HtmlOverlay {
  return {
    ...base(template.name),
    kind: 'html',
    html: template.html,
    width: template.width,
    height: template.height,
    layout: { x: 0.05, y: 0.05, scale: 1 },
  };
}

export function createImage(
  image: { uri: string; width: number; height: number } | null,
  name = 'Image',
): ImageOverlay {
  const w = image?.width ?? 640;
  const h = image?.height ?? 360;
  // Fit inside the frame at first; full-frame pictures (lineups, posters) fill it.
  const scale = Math.min(1, 1920 / w, 1080 / h);
  const fullFrame = w * scale >= 1900 || h * scale >= 1070;
  return {
    ...base(name),
    kind: 'image',
    uri: image?.uri ?? null,
    w,
    h,
    opacity: 1,
    layout: fullFrame
      ? { x: (1 - (w * scale) / 1920) / 2, y: (1 - (h * scale) / 1080) / 2, scale }
      : { x: 0.05, y: 0.05, scale },
  };
}

export function createBanner(name = 'Lower third banner'): BannerOverlay {
  return {
    ...base(name),
    kind: 'banner',
    title: 'Welcome to the match',
    subtitle: 'Live on SuperLive',
    bgColor: '#0B1220',
    textColor: '#FFFFFF',
    layout: { x: 0.05, y: 0.72, scale: 1 },
  };
}

export function createTicker(name = 'Ticker'): TickerOverlay {
  return {
    ...base(name),
    kind: 'ticker',
    text: 'Thanks for watching · Follow us for the next match',
    bgColor: '#E5243B',
    textColor: '#FFFFFF',
    speed: 0.08,
    layout: { x: 0, y: 0.94, scale: 1, widthFrac: 1 },
  };
}

/** A web page overlay; the URL is normalised to https when no scheme is given. */
export function createWeb(url: string, name?: string): WebOverlay {
  const full = normalizeUrl(url);
  let host = full;
  try {
    host = new URL(full).hostname;
  } catch {
    // keep the raw text as the name
  }
  return {
    ...base(name ?? host),
    kind: 'web',
    url: full,
    width: 1280,
    height: 720,
    refreshSec: 10,
    transparent: true,
    layout: { x: 0.6, y: 0.05, scale: 0.5 },
  };
}

export function normalizeUrl(raw: string): string {
  const t = raw.trim();
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export function createOverlay(kind: Exclude<OverlayKind, 'image' | 'html' | 'web'>): Overlay {
  switch (kind) {
    case 'scoreboard':
      return createScoreboard();
    case 'banner':
      return createBanner();
    case 'ticker':
      return createTicker();
  }
}

/** A new overlay (group) holding the given items; off air until shown. */
export function createGroup(name: string, items: Overlay[] = []): OverlayGroup {
  return { id: newId(), name, visible: false, items, updatedAt: Date.now() };
}

/** First-run library: a visible scoreboard plus a few hidden examples to switch on live. */
export function createDefaultLibrary(): OverlayGroup[] {
  const bug = createHtml(HTML_TEMPLATES.find((t) => t.id === 'score-bug'));
  bug.name = 'Score bug (HTML)';
  bug.layout = { x: 0.63, y: 0.05, scale: 1 };
  return [
    createGroup('Lower third banner', [createBanner()]),
    createGroup('Ticker', [createTicker()]),
    createGroup('Score bug (HTML)', [bug]),
    { ...createGroup('Scoreboard', [createScoreboard()]), visible: true },
  ];
}
