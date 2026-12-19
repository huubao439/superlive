import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/**
 * Storage for persisted Zustand stores (presets, destinations metadata, match state).
 * AsyncStorage is unencrypted: secrets go through `secrets.ts` instead.
 * On web it is backed by localStorage.
 */
export const persistStorage = createJSONStorage(() => AsyncStorage);
