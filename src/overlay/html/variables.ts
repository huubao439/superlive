import { mark } from '../../i18n';
import type { ClockDisplay, Period } from '../../match/clock';
import type { MatchSetup } from '../types';

/** Placeholders available in HTML overlays, written as {{name}}. */
export const VARIABLES = [
  { name: 'homeName', hint: mark('Home team name') },
  { name: 'awayName', hint: mark('Away team name') },
  { name: 'homeCode', hint: mark('3-letter code') },
  { name: 'awayCode', hint: mark('3-letter code') },
  { name: 'homeScore', hint: mark('Goals') },
  { name: 'awayScore', hint: mark('Goals') },
  { name: 'homeColor', hint: mark('Team colour, e.g. #E5243B') },
  { name: 'awayColor', hint: mark('Team colour') },
  { name: 'homeLogo', hint: mark('Logo image URL (for <img src>)') },
  { name: 'awayLogo', hint: mark('Logo image URL') },
  { name: 'clock', hint: mark('Match clock, e.g. 23:41 or HT') },
  { name: 'addedTime', hint: mark('Announced added minutes, e.g. +3') },
  { name: 'period', hint: mark('1H, HT, 2H or FT') },
  { name: 'periodLabel', hint: mark('1st half, Half time, …') },
  { name: 'tournament', hint: mark('Tournament name') },
] as const;

export type VariableName = (typeof VARIABLES)[number]['name'];
/** `extraTime` (stoppage time beside a stopped clock) is gone: empty, so older HTML still works. */
export type MatchVars = Record<VariableName | 'extraTime', string>;

const PERIOD_LABELS: Record<Period, string> = {
  '1H': '1st half',
  HT: 'Half time',
  '2H': '2nd half',
  FT: 'Full time',
};

export function matchVars(input: {
  setup: MatchSetup;
  homeScore: number;
  awayScore: number;
  period: Period;
  clock: ClockDisplay;
  addedMin: number;
}): MatchVars {
  const { setup } = input;
  const addedTime = input.addedMin > 0 ? `+${input.addedMin}` : '';
  return {
    homeName: setup.home.name,
    awayName: setup.away.name,
    homeCode: setup.home.code,
    awayCode: setup.away.code,
    homeScore: String(input.homeScore),
    awayScore: String(input.awayScore),
    homeColor: setup.home.color,
    awayColor: setup.away.color,
    homeLogo: setup.home.logoUri ?? '',
    awayLogo: setup.away.logoUri ?? '',
    clock: input.clock.main,
    addedTime,
    extraTime: '',
    period: input.period,
    periodLabel: PERIOD_LABELS[input.period],
    tournament: setup.tournament,
  };
}

const PLACEHOLDER = /\{\{\s*([a-zA-Z]+)\s*\}\}/g;

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Replaces {{name}} with the HTML-escaped value; unknown names are left as they are. */
export function fillTemplate(html: string, vars: MatchVars): string {
  return html.replace(PLACEHOLDER, (whole, name: string) =>
    name in vars ? escapeHtml(vars[name as VariableName]) : whole,
  );
}

/** The placeholder names a template uses (to skip re-rendering when nothing it shows changed). */
export function usedVariables(html: string): VariableName[] {
  const names = new Set<VariableName>();
  for (const m of html.matchAll(PLACEHOLDER)) {
    const name = m[1] as VariableName;
    if (VARIABLES.some((v) => v.name === name)) names.add(name);
  }
  return [...names];
}

/** Scripts never run in overlays: they are rendered once to a picture. */
export function stripScripts(html: string): string {
  return html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '').replace(/<script\b[^>]*>/gi, '');
}

/** The full document rendered for an overlay: transparent page of exactly width×height px. */
export function overlayDocument(html: string, width: number, height: number): string {
  const body = stripScripts(html);
  const base = `<style>html,body{margin:0;padding:0;background:transparent;width:${width}px;height:${height}px;overflow:hidden}</style>`;
  if (/<html[\s>]/i.test(body)) {
    // A full document: add the base style at the start of <head> (its own CSS still wins).
    return /<head[^>]*>/i.test(body)
      ? body.replace(/<head[^>]*>/i, (h) => `${h}<meta charset="utf-8">${base}`)
      : body.replace(/<html[^>]*>/i, (h) => `${h}<head><meta charset="utf-8">${base}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${base}</head><body>${body}</body></html>`;
}
