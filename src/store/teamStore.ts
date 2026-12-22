import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '../lib/id';
import { persistStorage } from '../lib/storage';
import type { Team } from '../overlay/types';
import { suggestCode, teamDetails, type SavedTeam } from '../teams/savedTeams';

type TeamState = {
  teams: SavedTeam[];
  /** Adds a team, or updates the one with `id`. An empty short name is made from the name. */
  save: (team: Team, id?: string) => SavedTeam;
  remove: (id: string) => void;
};

/** "My Teams": teams registered once and picked in scoreboards and matches. */
export const useTeamStore = create<TeamState>()(
  persist(
    (set) => ({
      teams: [],
      save: (team, id) => {
        const name = team.name.trim();
        const saved: SavedTeam = {
          ...teamDetails(team),
          id: id ?? newId(),
          name,
          code: team.code.trim() || suggestCode(name),
        };
        set((s) => ({
          teams: id ? s.teams.map((x) => (x.id === id ? saved : x)) : [...s.teams, saved],
        }));
        return saved;
      },
      remove: (id) => set((s) => ({ teams: s.teams.filter((x) => x.id !== id) })),
    }),
    { name: 'superlive.teams', version: 1, storage: persistStorage },
  ),
);
