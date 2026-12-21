import { Image, StyleSheet, Text, View } from 'react-native';

import { pickImage, type PickedImage, type PickImageOptions } from '../lib/images';
import { colors, spacing } from '../theme';
import { Button } from './ui';
import { useT } from '../i18n';

/** Thumbnail + "Choose image…" / "Remove". */
export function ImageRow({
  uri,
  label,
  onPick,
  onClear,
  testID,
}: {
  uri: string | null;
  label: string;
  onPick: () => void;
  onClear?: () => void;
  testID?: string;
}) {
  const t = useT();
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <View style={styles.thumb}>
          {uri ? (
            <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          ) : null}
        </View>
        <Button
          label={uri ? t('Change…') : t('Choose image…')}
          size="sm"
          onPress={onPick}
          testID={testID}
        />
        {uri && onClear ? (
          <Button label={t('Remove')} size="sm" variant="ghost" onPress={onClear} />
        ) : null}
      </View>
    </View>
  );
}

/** pickImage that logs and returns null on failure (e.g. photo permission denied). */
export async function safePickImage(opts: PickImageOptions): Promise<PickedImage | null> {
  try {
    return await pickImage(opts);
  } catch (e) {
    console.warn('[image] pick failed', e);
    return null;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});
