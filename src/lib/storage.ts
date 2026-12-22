import AsyncStorage from '@react-native-async-storage/async-storage';
import { Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { createJSONStorage } from 'zustand/middleware';

import { rebaseImageUris } from './imageUris';

/** Where pickImage keeps pictures (iOS only; web stores them as data: URIs). */
function imagesDir(): string | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const uri = Paths.document.uri;
    return uri ? `${uri.replace(/\/?$/, '/')}images/` : null;
  } catch {
    return null;
  }
}

/**
 * Storage for persisted Zustand stores (presets, destinations metadata, match state).
 * AsyncStorage is unencrypted: secrets go through `secrets.ts` instead.
 * On web it is backed by localStorage.
 */
export const persistStorage = createJSONStorage(() => ({
  getItem: async (name: string) => {
    const json = await AsyncStorage.getItem(name);
    const dir = json?.includes('/Documents/images/') ? imagesDir() : null;
    return json && dir ? rebaseImageUris(json, dir) : json;
  },
  setItem: (name: string, value: string) => AsyncStorage.setItem(name, value),
  removeItem: (name: string) => AsyncStorage.removeItem(name),
}));
