import { t } from '../i18n';

/** Not signed in to Facebook, or the sign-in has expired. */
export class FacebookSignInRequiredError extends Error {
  constructor(message = t('Sign in with Facebook to use your profile or Pages.')) {
    super(message);
    this.name = 'FacebookSignInRequiredError';
  }
}
