import * as SecureStore from 'expo-secure-store';

/**
 * Stream keys and tokens. On the phone they live in the Keychain via expo-secure-store,
 * never in AsyncStorage or the repo. Keys may only contain letters, digits, ".", "-" and "_".
 */
export const secrets = {
  get: (key: string): Promise<string | null> => SecureStore.getItemAsync(key),
  set: (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value),
  remove: (key: string): Promise<void> => SecureStore.deleteItemAsync(key),
};

export const streamKeySecret = (destinationId: string) => `streamkey_${destinationId}`;
