import { makeRedirectUri } from 'expo-auth-session';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Facebook Login settings. The App ID comes from EXPO_PUBLIC_FACEBOOK_APP_ID (a gitignored .env
 * locally, a GitHub repository variable in the iOS build) or `expo.extra.facebook.appId`.
 * App IDs are public; the app secret is never used or stored anywhere in the app.
 */
type FacebookExtra = { appId?: string; configId?: string };
const extra = (Constants.expoConfig?.extra?.facebook ?? {}) as FacebookExtra;

export const GRAPH_VERSION = 'v27.0';
export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

export function facebookAppId(): string {
  return (process.env.EXPO_PUBLIC_FACEBOOK_APP_ID || extra.appId || '').trim();
}

/**
 * Facebook Login for Business configuration (Meta dashboard → Facebook Login for Business →
 * Configurations, "User access token"). When set, the login dialog asks for `config_id` instead of
 * a scope list, as Meta recommends; the configuration holds the permissions. Not a secret.
 */
export function facebookConfigId(): string {
  return (process.env.EXPO_PUBLIC_FACEBOOK_CONFIG_ID || extra.configId || '').trim();
}

/** What the login dialog asks for: the configuration if there is one, otherwise the scopes. */
export function facebookLoginParams(): { scopes: string[]; extraParams: Record<string, string> } {
  const configId = facebookConfigId();
  return configId
    ? { scopes: [], extraParams: { config_id: configId } }
    : { scopes: FACEBOOK_SCOPES, extraParams: {} };
}

export function isFacebookSignInConfigured(): boolean {
  return facebookAppId() !== '' && (Platform.OS === 'ios' || Platform.OS === 'web');
}

/**
 * iOS: fb<APP_ID>://authorize (the scheme is registered by app.config.js).
 * Web: this site's /oauthredirect page (add it to "Valid OAuth Redirect URIs").
 */
export function facebookRedirectUri(): string {
  if (Platform.OS === 'web') return makeRedirectUri({ path: 'oauthredirect' });
  return `fb${facebookAppId()}://authorize`;
}

/**
 * Live videos on Pages need pages_manage_posts + pages_read_engagement (with pages_show_list to
 * list the Pages); live videos on your own profile need publish_video. business_management lets
 * me/accounts include Pages the person manages through a Business portfolio.
 */
export const FACEBOOK_SCOPES = [
  'public_profile',
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'publish_video',
  'business_management',
];

export const facebookDiscovery = {
  authorizationEndpoint: `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`,
  tokenEndpoint: `${GRAPH_BASE}/oauth/access_token`,
};
