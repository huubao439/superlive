/**
 * Dark, black-first look: pure black screens, outlined cards, red as the one accent colour, and
 * frosted "liquid glass" for everything that floats over video.
 */
export const colors = {
  bg: '#000000',
  surface: '#141414',
  surfaceHigh: '#1F1F1F',
  /** Filled inputs and pressed rows. */
  fill: '#1C1C1E',
  border: '#2A2A2A',
  text: '#FFFFFF',
  textMuted: '#8E8E93',
  accent: '#FF1F1F',
  ok: '#30D158',
  warn: '#FFB020',
  /** Kept for older call sites: primary actions are red too. */
  primary: '#FF1F1F',
  link: '#FF453A',
  teal: '#2EE6A8',
  facebook: '#1877F2',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

export const type = {
  largeTitle: { fontSize: 34, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: '800' as const },
  headline: { fontSize: 17, fontWeight: '700' as const },
  body: { fontSize: 17, fontWeight: '400' as const },
  caption: { fontSize: 14, fontWeight: '400' as const },
};

/** Team / banner colour choices offered by the colour picker. */
export const SWATCHES = [
  '#E5243B',
  '#F97316',
  '#F5A524',
  '#FACC15',
  '#2FBF71',
  '#0EA5E9',
  '#1E6BD6',
  '#6D28D9',
  '#DB2777',
  '#FFFFFF',
  '#9CA3AF',
  '#0B1220',
] as const;
