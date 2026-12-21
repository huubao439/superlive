import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '../lib/storage';

/** 'auto' follows the phone's language (Vietnamese if it is Vietnamese, otherwise English). */
export type LanguageChoice = 'auto' | 'en' | 'vi';

type AppState = {
  language: LanguageChoice;
  /** The first-launch intro was finished or skipped. */
  onboarded: boolean;
  setLanguage: (language: LanguageChoice) => void;
  setOnboarded: (onboarded: boolean) => void;
};

/** App-wide preferences, remembered between sessions. */
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      language: 'auto',
      onboarded: false,
      setLanguage: (language) => set({ language }),
      setOnboarded: (onboarded) => set({ onboarded }),
    }),
    {
      name: 'superlive.app',
      version: 1,
      storage: persistStorage,
      partialize: (s) => ({ language: s.language, onboarded: s.onboarded }),
    },
  ),
);

const subscribeHydration = (onChange: () => void) =>
  useAppStore.persist.onFinishHydration(onChange);

/** True once the saved language and intro flag are loaded (before that the app shows nothing). */
export function useAppHydrated(): boolean {
  return useSyncExternalStore(
    subscribeHydration,
    () => useAppStore.persist.hasHydrated(),
    () => false,
  );
}
