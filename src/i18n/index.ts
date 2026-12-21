import { getLocales } from 'expo-localization';
import { useCallback } from 'react';

import { useAppStore, type LanguageChoice } from '../store/appStore';
import { vi } from './vi';

export type Lang = 'en' | 'vi';
export type Vars = Record<string, string | number>;
/** Translates an English text; `{name}` in it is filled from `vars`. */
export type T = (text: string, vars?: Vars) => string;

let device: Lang | null = null;

/** The phone's language, as far as the app is translated (read once: iOS restarts apps on change). */
export function deviceLang(): Lang {
  if (device) return device;
  try {
    device = getLocales()[0]?.languageCode === 'vi' ? 'vi' : 'en';
  } catch {
    device = 'en';
  }
  return device;
}

export function resolveLang(choice: LanguageChoice): Lang {
  return choice === 'auto' ? deviceLang() : choice;
}

/**
 * The English text is the key: a text without a Vietnamese entry shows in English, so nothing is
 * ever blank. `src/i18n/__tests__/coverage.test.ts` checks every key has a translation.
 */
export function translate(lang: Lang, text: string, vars?: Vars): string {
  const s = lang === 'vi' ? (vi[text] ?? text) : text;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** The language shown now. */
export function currentLang(): Lang {
  return resolveLang(useAppStore.getState().language);
}

/** For code outside components (messages built when something happens). */
export const t: T = (text, vars) => translate(currentLang(), text, vars);

/** For components: re-renders them in the new language when it changes. */
export function useLang(): Lang {
  return useAppStore((s) => resolveLang(s.language));
}

export function useT(): T {
  const lang = useLang();
  return useCallback((text: string, vars?: Vars) => translate(lang, text, vars), [lang]);
}

/**
 * Marks a text for translation where it is defined (lists of options and similar, outside
 * components); it is translated with `t()` where it is shown.
 */
export const mark = (text: string): string => text;
