import type { MatchSetup, ScoreboardOverlay, Team, TeamOverride } from './types';

type Side = 'home' | 'away';
type Own = Pick<ScoreboardOverlay, 'teams' | 'tournament'>;

const KEYS: (keyof Team)[] = ['name', 'code', 'color', 'logoUri'];

/** The match setup as this scoreboard shows it: the Teams screen plus its own changes. */
export function scoreboardSetup(setup: MatchSetup, own: Own): MatchSetup {
  const { teams, tournament } = own;
  if (!teams && tournament === undefined) return setup;
  return {
    ...setup,
    tournament: tournament ?? setup.tournament,
    home: mergeTeam(setup.home, teams?.home),
    away: mergeTeam(setup.away, teams?.away),
  };
}

function mergeTeam(base: Team, own: TeamOverride | undefined): Team {
  if (!own) return base;
  const out = { ...base };
  for (const k of KEYS) if (own[k] !== undefined) (out as Record<string, unknown>)[k] = own[k];
  return out;
}

/**
 * The scoreboard's own fields after applying `patch` to `side`: fields equal to the Teams
 * screen's are dropped, so they keep following it. Returns undefined when nothing is left.
 */
export function withTeamPatch(
  setup: MatchSetup,
  own: Own,
  side: Side,
  patch: TeamOverride,
): ScoreboardOverlay['teams'] {
  const next = { ...own.teams, [side]: { ...own.teams?.[side], ...patch } };
  return prune(setup, next);
}

function prune(setup: MatchSetup, teams: ScoreboardOverlay['teams']): ScoreboardOverlay['teams'] {
  const out: NonNullable<ScoreboardOverlay['teams']> = {};
  for (const side of ['home', 'away'] as const) {
    const own = teams?.[side];
    if (!own) continue;
    const kept: TeamOverride = {};
    for (const k of KEYS) {
      if (own[k] !== undefined && own[k] !== setup[side][k]) {
        (kept as Record<string, unknown>)[k] = own[k];
      }
    }
    if (Object.keys(kept).length) out[side] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The tournament to store for this scoreboard: undefined when it matches the Teams screen. */
export function ownTournament(setup: MatchSetup, tournament: string): string | undefined {
  return tournament === setup.tournament ? undefined : tournament;
}

export function hasOwnTeams(own: Own): boolean {
  return !!own.teams || own.tournament !== undefined;
}
