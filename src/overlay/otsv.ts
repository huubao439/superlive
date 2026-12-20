import type { BoardState } from '../engine';
import type { MatchSetup, OtsvSettings, Overlay, ScoreboardOverlay } from './types';

/**
 * The Pro scoreboard: drawn by the streaming engine every frame (so its GOAL animation is in the
 * outgoing video, not only on screen). The app feeds it the score, team 2's short name and the
 * clock; it also keeps a PNG of the board at rest for the editor and thumbnails.
 */
export const DEFAULT_OTSV: OtsvSettings = {
  /** Empty = team 1's short name. */
  homeName: '',
  homeColor: '#BB0E68',
  awayColor: '#EF0107',
  awayTextColor: '#FFFFFF',
  effects: true,
};

/** Natural size in 1080p frame pixels (half the 1504 x 298 design): about 40% of the width. */
export const OTSV_SIZE = { w: 752, h: 149 };

export function isOtsv(o: Overlay | undefined): boolean {
  return o?.kind === 'scoreboard' && o.style === 'otsv';
}

export function otsvSettings(o: ScoreboardOverlay): OtsvSettings {
  return { ...DEFAULT_OTSV, ...o.otsv };
}

/** Team 2's name on the board: its short name, else its full name. */
export function boardAwayName(setup: MatchSetup): string {
  return (setup.away.code || setup.away.name).toUpperCase();
}

export function boardState(
  settings: OtsvSettings,
  setup: MatchSetup,
  homeScore: number,
  awayScore: number,
  clock: string,
): BoardState {
  return {
    design: 'otsv',
    home: homeScore,
    away: awayScore,
    homeName: (settings.homeName || setup.home.code || setup.home.name || 'HOME').toUpperCase(),
    awayName: boardAwayName(setup),
    homeColor: settings.homeColor,
    awayColor: settings.awayColor,
    awayTextColor: settings.awayTextColor,
    clock,
    effects: settings.effects,
    logoUri: settings.logoUri ?? '',
  };
}

export function sameBoard(a: BoardState | undefined, b: BoardState | undefined): boolean {
  if (!a || !b) return a === b;
  return (Object.keys(b) as (keyof BoardState)[]).every((k) => a[k] === b[k]);
}
