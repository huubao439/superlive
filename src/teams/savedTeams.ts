import type { Team } from '../overlay/types';

/** A team in "My Teams". Picking it copies its details, so later edits here never change a match. */
export type SavedTeam = Team & { id: string };

export const CODE_MAX = 5;

/** Short name for a team that has none: initials of several words, else the first letters. */
export function suggestCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const code =
    words.length > 1
      ? words.map((w) => [...w][0]).join('')
      : [...(words[0] ?? '')].slice(0, 4).join('');
  return [...code.toUpperCase()].slice(0, CODE_MAX).join('');
}

/** Only the details a scoreboard or the match needs. */
export function teamDetails({ name, code, color, logoUri }: Team): Team {
  return { name, code, color, logoUri };
}

/** Lower case without accents, so "duong" finds "Dưỡng". */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

/** Teams matching `query` by name or short name, in alphabetical order. */
export function findTeams(teams: SavedTeam[], query = ''): SavedTeam[] {
  const q = plain(query.trim());
  return teams
    .filter((x) => !q || plain(x.name).includes(q) || plain(x.code).includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Black or white, whichever reads better on `bg` (#RRGGBB). */
export function readableOn(bg: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(bg);
  if (!m) return '#FFFFFF';
  const [r = 0, g = 0, b = 0] = m.slice(1).map((x) => parseInt(x, 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#000000' : '#FFFFFF';
}
