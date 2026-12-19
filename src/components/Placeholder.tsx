import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '../theme';

type Props = { title: string; milestone: string; description: string };

/** Temporary body for screens that arrive in later milestones. */
export function Placeholder({ title, milestone, description }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.badge}>{milestone}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  badge: {
    color: colors.bg,
    backgroundColor: colors.textMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  description: { color: colors.textMuted, fontSize: 15, textAlign: 'center', maxWidth: 420 },
});
