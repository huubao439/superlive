/**
 * Web fallback: expo-secure-store has no web implementation. The web build is only a
 * development mock, so keys go in localStorage (unencrypted) under a "secret:" prefix.
 */
const PREFIX = 'secret:';

export const secrets = {
  get: async (key: string): Promise<string | null> => localStorage.getItem(PREFIX + key),
  set: async (key: string, value: string): Promise<void> => {
    localStorage.setItem(PREFIX + key, value);
  },
  remove: async (key: string): Promise<void> => {
    localStorage.removeItem(PREFIX + key);
  },
};

export const streamKeySecret = (destinationId: string) => `streamkey_${destinationId}`;
