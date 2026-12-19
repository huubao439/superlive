import { exchangeCodeAsync, ResponseType, useAuthRequest } from 'expo-auth-session';
import { useState } from 'react';
import { Platform } from 'react-native';

import { useDestinationStore } from '../store/destinationStore';
import { YOUTUBE_ACCOUNT_DESTINATION } from '../store/youtubeStore';

import { loadYouTubeAccount } from './controller';
import {
  googleClientId,
  googleDiscovery,
  googleRedirectUri,
  isYouTubeSignInConfigured,
  YOUTUBE_SCOPE,
} from './config';
import { clearToken, saveToken } from './tokens';

const isWeb = Platform.OS === 'web';

/**
 * Google sign-in for YouTube.
 * - iOS: authorization code + PKCE with the iOS client (no client secret), exchanged in-app;
 *   Google returns a refresh token for installed apps.
 * - Web (PC testing): implicit flow with the web client; the token lasts an hour, no refresh.
 * The request is prepared on mount so the web popup opens straight from the button press.
 */
export function useYouTubeSignIn() {
  const configured = isYouTubeSignInConfigured();
  const redirectUri = googleRedirectUri();
  const [request, , promptAsync] = useAuthRequest(
    {
      clientId: googleClientId() || 'not-configured',
      scopes: [YOUTUBE_SCOPE],
      redirectUri,
      responseType: isWeb ? ResponseType.Token : ResponseType.Code,
      usePKCE: !isWeb,
      extraParams: { prompt: 'select_account consent' },
    },
    googleDiscovery,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    if (!configured || !request) return;
    setError(null);
    setBusy(true);
    try {
      const result = await promptAsync();
      if (result.type === 'cancel' || result.type === 'dismiss') return;
      if (result.type !== 'success') {
        const why =
          result.type === 'error' ? (result.error?.message ?? 'unknown error') : result.type;
        throw new Error(`Google sign-in failed: ${why}`);
      }
      if (isWeb) {
        const accessToken = result.params.access_token;
        if (!accessToken) throw new Error('Google sign-in returned no access token.');
        await saveToken({
          accessToken,
          expiresAt: Date.now() + Number(result.params.expires_in ?? 3600) * 1000,
        });
      } else {
        const tokens = await exchangeCodeAsync(
          {
            clientId: googleClientId(),
            code: result.params.code ?? '',
            redirectUri,
            extraParams: { code_verifier: request.codeVerifier ?? '' },
          },
          googleDiscovery,
        );
        await saveToken({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresAt: Date.now() + (tokens.expiresIn ?? 3600) * 1000,
        });
      }
      await loadYouTubeAccount();
      // First sign-in: make the channel the destination unless one is already chosen.
      const dest = useDestinationStore.getState();
      if (!dest.selectedId) dest.select(YOUTUBE_ACCOUNT_DESTINATION);
    } catch (e) {
      await clearToken();
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return { configured, ready: configured && !!request, busy, error, signIn, redirectUri };
}
