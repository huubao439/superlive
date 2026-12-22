import { ResponseType, useAuthRequest } from 'expo-auth-session';
import { useState } from 'react';

import {
  facebookAppId,
  facebookDiscovery,
  facebookLoginParams,
  facebookRedirectUri,
  isFacebookSignInConfigured,
} from './config';
import { loadFacebookAccount } from './controller';
import { clearFacebookToken, saveFacebookToken } from './tokens';
import { t } from '../i18n';

/**
 * Facebook Login (manual flow, response_type=token). Exchanging a code needs the app secret, which
 * an app without a server must not hold, so the token comes straight back from the login dialog.
 * It is short-lived (about 1–2 hours); signing in again is one tap while Facebook remembers you.
 */
export function useFacebookSignIn() {
  const configured = isFacebookSignInConfigured();
  const redirectUri = facebookRedirectUri();
  const login = facebookLoginParams();
  const [request, , promptAsync] = useAuthRequest(
    {
      clientId: facebookAppId() || 'not-configured',
      scopes: login.scopes,
      redirectUri,
      responseType: ResponseType.Token,
      usePKCE: false,
      extraParams: { display: 'popup', auth_type: 'rerequest', ...login.extraParams },
    },
    facebookDiscovery,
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
        console.log(
          'Facebook sign-in failed',
          result.type,
          'params' in result ? result.params.error : '',
        );
        const denied = 'params' in result && result.params.error === 'access_denied';
        throw new Error(
          denied
            ? t('You did not allow SuperLive to use Facebook. Sign in again and allow everything.')
            : t(
                'Facebook sign-in failed. While the Meta app is in development mode, only people with a role on the app can sign in.',
              ),
        );
      }
      const accessToken = result.params.access_token;
      if (!accessToken) throw new Error(t('Facebook sign-in returned no access token.'));
      const expiresIn = Number(result.params.expires_in ?? 3600);
      await saveFacebookToken({
        accessToken,
        expiresAt: Date.now() + (expiresIn > 0 ? expiresIn : 3600) * 1000,
      });
      await loadFacebookAccount();
    } catch (e) {
      await clearFacebookToken();
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return { configured, ready: configured && !!request, busy, error, signIn, redirectUri };
}
