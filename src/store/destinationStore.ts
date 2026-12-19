import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { newId } from '../lib/id';
import { secrets, streamKeySecret } from '../lib/secrets';
import { persistStorage } from '../lib/storage';
import type { Destination, DestinationDraft } from '../stream/destinations';

type DestinationState = {
  destinations: Destination[];
  selectedId: string | null;
  /** Creates (id undefined) or updates a destination. An empty key keeps the saved one. */
  save: (draft: DestinationDraft, id?: string) => Promise<string>;
  remove: (id: string) => Promise<void>;
  select: (id: string) => void;
};

/** Destination metadata is persisted; stream keys go to secure storage only. */
export const useDestinationStore = create<DestinationState>()(
  persist(
    (set, get) => ({
      destinations: [],
      selectedId: null,

      save: async (draft, id) => {
        const existing = id ? get().destinations.find((d) => d.id === id) : undefined;
        const destId = existing?.id ?? newId();
        const key = draft.streamKey.trim();
        if (key) await secrets.set(streamKeySecret(destId), key);

        const dest: Destination = {
          id: destId,
          name: draft.name.trim(),
          platform: draft.platform,
          serverUrl: draft.serverUrl.trim(),
          hasKey: Boolean(key) || Boolean(existing?.hasKey),
          createdAt: existing?.createdAt ?? Date.now(),
        };
        set((s) => ({
          destinations: existing
            ? s.destinations.map((d) => (d.id === destId ? dest : d))
            : [...s.destinations, dest],
          selectedId: s.selectedId ?? destId,
        }));
        return destId;
      },

      remove: async (id) => {
        await secrets.remove(streamKeySecret(id));
        set((s) => {
          const destinations = s.destinations.filter((d) => d.id !== id);
          const selectedId = s.selectedId === id ? (destinations[0]?.id ?? null) : s.selectedId;
          return { destinations, selectedId };
        });
      },

      select: (id) => set({ selectedId: id }),
    }),
    {
      name: 'superlive.destinations',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({ destinations: s.destinations, selectedId: s.selectedId }),
    },
  ),
);

export function getStreamKey(destinationId: string): Promise<string | null> {
  return secrets.get(streamKeySecret(destinationId));
}
