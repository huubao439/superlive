/** Overlay preset data model. Presets are persisted as JSON (see presetStore). */

export type LayerId = 'scoreboard' | 'logo' | 'banner' | 'ticker' | 'poster';

/** Bottom to top. The poster covers everything when shown. */
export const LAYER_IDS: readonly LayerId[] = ['banner', 'ticker', 'scoreboard', 'logo', 'poster'];

export const LAYER_LABELS: Record<LayerId, string> = {
  scoreboard: 'Scoreboard',
  logo: 'Logo',
  banner: 'Banner',
  ticker: 'Ticker',
  poster: 'Poster',
};

export type Team = {
  name: string;
  /** 3-letter code shown on the scoreboard, e.g. "OTS". */
  code: string;
  color: string;
  logoUri: string | null;
};

export type ScoreboardStyle = 'compact' | 'centered';

export type ScoreboardConfig = {
  style: ScoreboardStyle;
  /** Optional line above the scoreboard; empty string hides it. */
  tournament: string;
  halfLengthMin: number;
  home: Team;
  away: Team;
};

export type LogoConfig = { uri: string | null; opacity: number };

export type BannerConfig = {
  title: string;
  subtitle: string;
  bgColor: string;
  textColor: string;
};

export type TickerConfig = {
  text: string;
  bgColor: string;
  textColor: string;
  /** Scroll speed in frame widths per second. */
  speed: number;
};

export type PosterConfig = { uri: string | null; caption: string };

/**
 * Where a layer sits in the output frame. x/y are the top-left corner as fractions (0..1);
 * scale multiplies the layer's natural pixel size (its captured PNG size on a 1080p frame).
 */
export type LayerLayout = {
  x: number;
  y: number;
  scale: number;
  visible: boolean;
  /** Ticker only: box width as a fraction of the frame (the strip scrolls inside it). */
  widthFrac?: number;
};

export type OverlayPreset = {
  id: string;
  name: string;
  updatedAt: number;
  scoreboard: ScoreboardConfig;
  logo: LogoConfig;
  banner: BannerConfig;
  ticker: TickerConfig;
  poster: PosterConfig;
  layout: Record<LayerId, LayerLayout>;
};
