import { refreshAsync, revokeAsync } from 'expo-auth-session';

import { secrets } from '../lib/secrets';
import { googleClientId, googleDiscovery } from './config';
import { t } from '../i18n';

/** Google tokens, kept in the Keychain (secure store), never in AsyncStorage. */
export type StoredToken = {
  accessToken: string;
  /** iOS only: web uses the implicit flow, which has no refresh token. */
  refreshToken?: string;
  /** Epoch ms. */
  expiresAt: number;
};

const TOKEN_KEY = 'youtube_token';
/** Refresh a minute early so a token never expires mid-request. */
const EARLY_MS = 60_000;

export class SignInRequiredError extends Error {
  constructor(message = t('Sign in with Google to use your YouTube channel.')) {
    super(message);
    this.name = 'SignInRequiredError';
  }
}

export async function saveToken(token: StoredToken): Promise<void> {
  await secrets.set(TOKEN_KEY, JSON.stringify(token));
}

export async function loadToken(): Promise<StoredToken | null> {
  const raw = await secrets.get(TOKEN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredToken;
  } catch {
    return null;
  }
}

export async function clearToken(): Promise<void> {
  await secrets.remove(TOKEN_KEY);
}

let refreshing: Promise<string> | null = null;

/** A valid access token, refreshed when needed. Throws SignInRequiredError if the user must sign in. */
export async function getAccessToken(now = Date.now()): Promise<string> {
  const token = await loadToken();
  if (!token) throw new SignInRequiredError();
  if (now < token.expiresAt - EARLY_MS) return token.accessToken;
  if (!token.refreshToken) {
    throw new SignInRequiredError(t('Your Google sign-in has expired. Sign in again.'));
  }
  // Several API calls can race here; share one refresh.
  refreshing ??= refresh(token).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function refresh(token: StoredToken): Promise<string> {
  try {
    const result = await refreshAsync(
      { clientId: googleClientId(), refreshToken: token.refreshToken },
      googleDiscovery,
    );
    await saveToken({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken ?? token.refreshToken,
      expiresAt: Date.now() + (result.expiresIn ?? 3600) * 1000,
    });
    return result.accessToken;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/invalid_grant|expired|revoked/i.test(message)) {
      await clearToken();
      // Google expires refresh tokens after 7 days while the OAuth app is in "Testing" mode.
      throw new SignInRequiredError(
        t(
          'Google sign-in expired (test-mode apps must sign in again every 7 days). Sign in again.',
        ),
      );
    }
    throw e;
  }
}

/** Revokes the grant at Google (best effort) and forgets the tokens. */
export async function revokeAndClear(): Promise<void> {
  const token = await loadToken();
  await clearToken();
  if (!token) return;
  await revokeAsync(
    { token: token.refreshToken ?? token.accessToken, clientId: googleClientId() },
    googleDiscovery,
  ).catch(() => undefined);
}
