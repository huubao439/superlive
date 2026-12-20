/**
 * Overlay library data model. The library is an ordered list of OverlayGroups (bottom to top)
 * persisted by overlayStore. What the app calls an "overlay" is a group: several items
 * (scoreboards, images, HTML, banners...) laid out together and shown or hidden live as one.
 * In code, `Overlay` is one item.
 */

export type Team = {
  name: string;
  /** Short name (up to 5 letters) shown on the scoreboard, e.g. "HOME". */
  code: string;
  color: string;
  logoUri: string | null;
};

/**
 * Teams and match settings (matchStore): the defaults for every scoreboard and HTML overlay. A
 * scoreboard may override them for itself (ScoreboardOverlay.teams / .tournament).
 */
export type MatchSetup = {
  /** Optional line above the scoreboard; empty string hides it. */
  tournament: string;
  halfLengthMin: number;
  home: Team;
  away: Team;
};

/**
 * classic: two team boxes around a score box with the brand logo, clock tab below (default).
 * otsv: the "Pro" board (from the OTSV package), drawn by the streaming engine itself with a 5 s
 *   GOAL animation. The id stays 'otsv' so saved libraries keep working.
 */
export type ScoreboardStyle = 'classic' | 'compact' | 'centered' | 'otsv';

/** Settings of the Pro board (its own "Scoreboard Setting"); see overlay/otsv.ts. */
export type OtsvSettings = {
  /** Text in the left (team 1) box; team 2 comes from the match. */
  homeName: string;
  homeColor: string;
  awayColor: string;
  awayTextColor: string;
  /** Play the GOAL animation when a score goes up. */
  effects: boolean;
  /** Picture in the middle of the board; null/missing = the built-in Score Board Logo. */
  logoUri?: string | null;
};

/** Colours of the classic scoreboard ("Scoreboard Setting" screen). */
export type ScoreboardColors = {
  homeBg: string;
  homeText: string;
  awayBg: string;
  awayText: string;
  /** Score digits ("Score Title Color"). */
  scoreText: string;
  /** Score box ("Set Background Color"). */
  scoreBg: string;
  /** Clock tab text ("Game Title Color"). */
  clockText: string;
  /** Clock tab ("Game Background Color"). */
  clockBg: string;
};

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

export type OverlayKind = 'scoreboard' | 'html' | 'web' | 'image' | 'banner' | 'ticker';

export const KIND_LABELS: Record<OverlayKind, string> = {
  scoreboard: 'Scoreboard',
  html: 'HTML',
  web: 'Web page',
  image: 'Image',
  banner: 'Banner',
  ticker: 'Ticker',
};

type OverlayBase = {
  /** Unique across the whole library (captures and engine layers are keyed by it). */
  id: string;
  name: string;
  /** Part of its overlay's output ("Show" in the editor). On air only while the group is too. */
  visible: boolean;
  /** Locked overlays can't be dragged in the editor. */
  locked: boolean;
  layout: LayerLayout;
  updatedAt: number;
};

export type ScoreboardOverlay = OverlayBase & {
  kind: 'scoreboard';
  style: ScoreboardStyle;
  colors: ScoreboardColors;
  /** "Media brand logo" between the two scores; null shows a dash. */
  brandLogoUri: string | null;
  /** Pro board settings (style 'otsv'); missing fields use DEFAULT_OTSV. */
  otsv?: OtsvSettings;
  /**
   * This scoreboard's own team details, edited in the overlay; a missing field follows the Teams
   * screen. Editing them never changes the Teams screen or other overlays.
   */
  teams?: { home?: TeamOverride; away?: TeamOverride };
  /** This scoreboard's own tournament line; missing = the Teams screen's. */
  tournament?: string;
};

export type TeamOverride = Partial<Team>;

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

/**
 * A live web page (embed URL), e.g. a league table or sponsor widget. The page is loaded with its
 * scripts in a hidden browser at width×height px and re-captured every refreshSec seconds.
 */
export type WebOverlay = OverlayBase & {
  kind: 'web';
  url: string;
  width: number;
  height: number;
  refreshSec: number;
  /** Page background left transparent (pages with a transparent body show only their content). */
  transparent: boolean;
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

/** One item of an overlay. */
export type Overlay =
  ScoreboardOverlay | HtmlOverlay | WebOverlay | ImageOverlay | BannerOverlay | TickerOverlay;

/**
 * What the app calls an "overlay": a named set of items laid out together on one canvas and put
 * on air or taken off as one (one button on the Live screen).
 */
export type OverlayGroup = {
  id: string;
  name: string;
  /** On the stream right now. */
  visible: boolean;
  /** Bottom to top. */
  items: Overlay[];
  updatedAt: number;
};

/** Fields an editor may change (not the id or kind). */
export type OverlayPatch = Partial<
  Omit<ScoreboardOverlay, 'id' | 'kind'> &
    Omit<HtmlOverlay, 'id' | 'kind'> &
    Omit<WebOverlay, 'id' | 'kind'> &
    Omit<ImageOverlay, 'id' | 'kind'> &
    Omit<BannerOverlay, 'id' | 'kind'> &
    Omit<TickerOverlay, 'id' | 'kind'>
>;

/** What the built-in scoreboard view draws: the match setup plus the overlay's look. */
export type ScoreboardConfig = MatchSetup & {
  style: ScoreboardStyle;
  colors: ScoreboardColors;
  brandLogoUri: string | null;
};
