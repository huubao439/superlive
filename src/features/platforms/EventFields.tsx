import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { styles as ui } from '../../components/ui';
import { colors, spacing } from '../../theme';
import { useT } from '../../i18n';

/** "Event Title" and "Event Description" filled fields (shared with Facebook). */
export function EventTextFields({
  title,
  setTitle,
  description,
  setDescription,
  maxTitle,
}: {
  title: string;
  setTitle: (t: string) => void;
  description: string;
  setDescription: (t: string) => void;
  maxTitle: number;
}) {
  const t = useT();
  return (
    <>
      <View style={ui.field}>
        <Text style={ui.fieldLabel}>{t('Event Title')}</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={maxTitle}
          placeholder={t('Event Title')}
          placeholderTextColor={colors.textMuted}
          style={ui.input}
          testID="event-title"
        />
      </View>
      <View style={ui.field}>
        <Text style={ui.fieldLabel}>{t('Event Description')}</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder={t('Event Description')}
          placeholderTextColor={colors.textMuted}
          style={[ui.input, { minHeight: 110, textAlignVertical: 'top' }]}
          testID="event-description"
        />
      </View>
    </>
  );
}

export function ThumbPicker({ uri, onPress }: { uri: string | null; onPress: () => void }) {
  const t = useT();
  return (
    <Pressable onPress={onPress} style={styles.thumbWrap} accessibilityRole="button">
      <View style={styles.thumb}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <Ionicons name="image-outline" size={48} color="#555" />
        )}
      </View>
      <Text style={styles.thumbText}>{t('Tap to change photo')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  thumbWrap: { alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  thumb: {
    width: 220,
    aspectRatio: 16 / 9,
    borderRadius: 8,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbText: { color: colors.text, fontSize: 18, fontWeight: '600' },
});
