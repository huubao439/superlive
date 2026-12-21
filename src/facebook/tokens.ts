import { secrets } from '../lib/secrets';
import { t } from '../i18n';

/**
 * The Facebook user access token, kept in the Keychain (secure store). Without a server the app
 * can't swap it for a long-lived one (that needs the app secret), so it lasts about 1–2 hours and
 * the user signs in again when it expires (one tap while Facebook remembers them).
 */
export type FacebookToken = { accessToken: string; expiresAt: number };

const TOKEN_KEY = 'facebook_token';
const EARLY_MS = 60_000;

export class FacebookSignInRequiredError extends Error {
  constructor(message = t('Sign in with Facebook to use your profile or Pages.')) {
    super(message);
    this.name = 'FacebookSignInRequiredError';
  }
}

export async function saveFacebookToken(token: FacebookToken): Promise<void> {
  await secrets.set(TOKEN_KEY, JSON.stringify(token));
}

export async function loadFacebookToken(): Promise<FacebookToken | null> {
  const raw = await secrets.get(TOKEN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FacebookToken;
  } catch {
    return null;
  }
}

export async function clearFacebookToken(): Promise<void> {
  await secrets.remove(TOKEN_KEY);
}

export async function getFacebookToken(now = Date.now()): Promise<string> {
  const token = await loadFacebookToken();
  if (!token) throw new FacebookSignInRequiredError();
  if (now >= token.expiresAt - EARLY_MS) {
    throw new FacebookSignInRequiredError(t('Your Facebook sign-in has expired. Sign in again.'));
  }
  return token.accessToken;
}
