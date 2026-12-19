// Dynamic config on top of app.json. Google sign-in on iOS redirects to the reversed iOS client ID
// (com.googleusercontent.apps.<id>:/oauthredirect), so that URL scheme must be registered.
//
// The client ID comes from the environment (a gitignored .env locally, GitHub repository variables
// in the iOS CI build), falling back to `extra.google.iosClientId` in app.json.
// Never put a client secret here: the app doesn't use one.
module.exports = ({ config }) => {
  const iosClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
    config.extra?.google?.iosClientId ||
    ''
  ).trim();
  if (!iosClientId) return config;
  const reversed =
    process.env.GOOGLE_IOS_URL_SCHEME?.trim() ||
    `com.googleusercontent.apps.${iosClientId.replace(/\.apps\.googleusercontent\.com$/, '')}`;
  const existing = config.ios?.scheme;
  const schemes = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), reversed];
  return { ...config, ios: { ...config.ios, scheme: [...new Set(schemes)] } };
};
