import { Alert } from 'react-native';

import { t } from '../i18n';

/** Yes/No dialog. Resolves true when the user confirms. */
export function confirm(title: string, message: string, confirmLabel?: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: t('Cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel ?? t('OK'), style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}
