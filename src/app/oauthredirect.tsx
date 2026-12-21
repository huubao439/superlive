import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';
import { useT } from '../i18n';

/**
 * Web only: Google redirects the sign-in popup here. The root layout's
 * WebBrowser.maybeCompleteAuthSession() hands the result to the opener and closes the popup.
 * (On iOS the redirect goes to the reversed-client-ID scheme and never shows a screen.)
 */
export default function OAuthRedirectScreen() {
  const t = useT();
  return (
    <View style={styles.root}>
      <Text style={styles.text}>{t('Signing in…')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  text: { color: colors.textMuted, fontSize: 16 },
});
