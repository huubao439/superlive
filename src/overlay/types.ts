/**
 * Overlay library data model. The library is an ordered list (bottom to top) persisted by
 * overlayStore; each overlay is shown or hidden live from the Live screen.
 */

export type Team = {
  name: string;
  /** 3-letter code shown on the scoreboard, e.g. "OTS". */
  code: string;
  color: string;
  logoUri: string | null;
};

/** Teams and match settings, shared by every scoreboard and HTML overlay (matchStore). */
export type MatchSetup = {
  /** Optional line above the scoreboard; empty string hides it. */
  tournament: string;
  halfLengthMin: number;
  home: Team;
  away: Team;
};

export type ScoreboardStyle = 'compact' | 'centered';

/**
 * Where an overlay sits in the output frame. x/y are the top-left corner as fractions (0..1);
 * scale multiplies the overlay's natural pixel size (its PNG size on a 1080p frame).
 */
export type LayerLayout = {
  x: number;
  y: number;
  scale: number;
  /** Ticker only: box width as a fraction of the frame (the strip scrolls inside it). */
  widthFrac?: number;
};

export type OverlayKind = 'scoreboard' | 'html' | 'image' | 'banner' | 'ticker';

export const KIND_LABELS: Record<OverlayKind, string> = {
  scoreboard: 'Scoreboard',
  html: 'HTML',
  image: 'Image',
  banner: 'Banner',
  ticker: 'Ticker',
};

type OverlayBase = {
  id: string;
  name: string;
  /** Shown on the stream right now. */
  visible: boolean;
  /** Locked overlays can't be dragged in the editor. */
  locked: boolean;
  layout: LayerLayout;
  updatedAt: number;
};

export type ScoreboardOverlay = OverlayBase & { kind: 'scoreboard'; style: ScoreboardStyle };

/**
 * Your own HTML + CSS, rendered at width×height px (1080p frame pixels) on a transparent
 * background. {{placeholders}} are filled with live match data (see html/variables.ts).
 */
export type HtmlOverlay = OverlayBase & {
  kind: 'html';
  html: string;
  width: number;
  height: number;
};

/** A picture (logo, lineup, sponsor card). w/h is its natural size in frame pixels. */
export type ImageOverlay = OverlayBase & {
  kind: 'image';
  uri: string | null;
  w: number;
  h: number;
  opacity: number;
};

export type BannerOverlay = OverlayBase & {
  kind: 'banner';
  title: string;
  subtitle: string;
  bgColor: string;
  textColor: string;
};

export type TickerOverlay = OverlayBase & {
  kind: 'ticker';
  text: string;
  bgColor: string;
  textColor: string;
  /** Scroll speed in frame widths per second. */
  speed: number;
};

export type Overlay =
  ScoreboardOverlay | HtmlOverlay | ImageOverlay | BannerOverlay | TickerOverlay;

/** Fields an editor may change (not the id or kind). */
export type OverlayPatch = Partial<
  Omit<ScoreboardOverlay, 'id' | 'kind'> &
    Omit<HtmlOverlay, 'id' | 'kind'> &
    Omit<ImageOverlay, 'id' | 'kind'> &
    Omit<BannerOverlay, 'id' | 'kind'> &
    Omit<TickerOverlay, 'id' | 'kind'>
>;

/** What the built-in scoreboard view draws: the match setup plus the overlay's style. */
export type ScoreboardConfig = MatchSetup & { style: ScoreboardStyle };
