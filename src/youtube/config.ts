import Constants from 'expo-constants';
import { makeRedirectUri } from 'expo-auth-session';
import { Platform } from 'react-native';

/**
 * Google OAuth settings for YouTube sign-in.
 *
 * Client IDs come from `expo.extra.google` in app.json (README §9 explains how to create them),
 * or from EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID / EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID at bundle time.
 * Client IDs are public by design; there is no client secret anywhere in the app.
 */
type GoogleExtra = { iosClientId?: string; webClientId?: string };

const extra = (Constants.expoConfig?.extra?.google ?? {}) as GoogleExtra;

export const googleClientIds = {
  ios: (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || extra.iosClientId || '').trim(),
  web: (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || extra.webClientId || '').trim(),
};

/** The client ID for this platform, or '' when YouTube sign-in isn't set up (Android: on hold). */
export function googleClientId(): string {
  if (Platform.OS === 'ios') return googleClientIds.ios;
  if (Platform.OS === 'web') return googleClientIds.web;
  return '';
}

export function isYouTubeSignInConfigured(): boolean {
  return googleClientId() !== '';
}

/** `com.googleusercontent.apps.<id>`: the URL scheme Google redirects iOS clients to. */
export function reversedClientId(clientId: string): string {
  return `com.googleusercontent.apps.${clientId.replace(/\.apps\.googleusercontent\.com$/, '')}`;
}

/**
 * iOS: the reversed client ID scheme (registered by app.config.js).
 * Web: this site's /oauthredirect page, which must be an authorized redirect URI of the web client.
 */
export function googleRedirectUri(): string {
  if (Platform.OS === 'web') return makeRedirectUri({ path: 'oauthredirect' });
  return `${reversedClientId(googleClientId())}:/oauthredirect`;
}

/** Manage YouTube broadcasts and streams (covers channels.list too). */
export const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube';

export const googleDiscovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};
