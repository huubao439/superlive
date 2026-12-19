// Dynamic config on top of app.json: registers the URL schemes that sign-in redirects back to.
// - Google (YouTube): the reversed iOS client ID, com.googleusercontent.apps.<id>:/oauthredirect
// - Facebook: fb<APP_ID>://authorize
//
// The IDs come from the environment (a gitignored .env locally, GitHub repository variables in the
// iOS CI build), falling back to `extra.google.iosClientId` / `extra.facebook.appId` in app.json.
// Never put a client secret or app secret here: the app doesn't use one.
module.exports = ({ config }) => {
  const schemes = [];

  const iosClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
    config.extra?.google?.iosClientId ||
    ''
  ).trim();
  if (iosClientId) {
    schemes.push(
      process.env.GOOGLE_IOS_URL_SCHEME?.trim() ||
        `com.googleusercontent.apps.${iosClientId.replace(/\.apps\.googleusercontent\.com$/, '')}`,
    );
  }

  const facebookAppId = (
    process.env.EXPO_PUBLIC_FACEBOOK_APP_ID ||
    config.extra?.facebook?.appId ||
    ''
  ).trim();
  if (facebookAppId) schemes.push(`fb${facebookAppId}`);

  if (!schemes.length) return config;
  const existing = config.ios?.scheme;
  const all = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), ...schemes];
  return { ...config, ios: { ...config.ios, scheme: [...new Set(all)] } };
};
