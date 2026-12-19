// Dynamic config on top of app.json. Google sign-in on iOS redirects to the reversed iOS client ID
// (com.googleusercontent.apps.<id>:/oauthredirect), so that URL scheme must be registered. It is
// derived here from `extra.google.iosClientId`, so the client ID is pasted in one place only.
// Client IDs are not secrets (they ship inside every app binary); never put a client secret here.
module.exports = ({ config }) => {
  const iosClientId = config.extra?.google?.iosClientId?.trim();
  if (!iosClientId) return config;
  const reversed = `com.googleusercontent.apps.${iosClientId.replace(/\.apps\.googleusercontent\.com$/, '')}`;
  const existing = config.ios?.scheme;
  const schemes = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), reversed];
  return { ...config, ios: { ...config.ios, scheme: [...new Set(schemes)] } };
};
