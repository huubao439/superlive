import { newId } from '../lib/id';
import { HTML_TEMPLATES, type HtmlTemplate } from './html/templates';
import type {
  BannerOverlay,
  HtmlOverlay,
  ImageOverlay,
  MatchSetup,
  Overlay,
  OverlayKind,
  ScoreboardOverlay,
  TickerOverlay,
} from './types';

export const DEFAULT_SETUP: MatchSetup = {
  tournament: 'OTSV League',
  halfLengthMin: 45,
  home: { name: 'OTSV FC', code: 'OTS', color: '#E5243B', logoUri: null },
  away: { name: 'Dưỡng Sinh', code: 'DSC', color: '#1E6BD6', logoUri: null },
};

const base = (name: string) => ({
  id: newId(),
  name,
  visible: false,
  locked: false,
  updatedAt: Date.now(),
});

export function createScoreboard(name = 'Scoreboard'): ScoreboardOverlay {
  return {
    ...base(name),
    kind: 'scoreboard',
    style: 'compact',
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

export function createOverlay(kind: Exclude<OverlayKind, 'image' | 'html'>): Overlay {
  switch (kind) {
    case 'scoreboard':
      return createScoreboard();
    case 'banner':
      return createBanner();
    case 'ticker':
      return createTicker();
  }
}

/** First-run library: a visible scoreboard plus a few hidden examples to switch on live. */
export function createDefaultLibrary(): Overlay[] {
  const scoreboard = { ...createScoreboard(), visible: true };
  const bug = createHtml(HTML_TEMPLATES.find((t) => t.id === 'score-bug'));
  bug.name = 'Score bug (HTML)';
  bug.layout = { x: 0.63, y: 0.05, scale: 1 };
  return [createBanner(), createTicker(), bug, scoreboard];
}
