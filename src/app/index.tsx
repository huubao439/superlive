import { Link, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useEngineHello } from '../engine/useEngineHello';
import { useEngineStore } from '../store/engineStore';
import { colors, spacing } from '../theme';

const NAV: { href: Href; label: string; hint: string }[] = [
  { href: '/destinations', label: 'Destinations', hint: 'YouTube, Facebook, custom RTMP' },
  { href: '/overlay-editor', label: 'Overlay Editor', hint: 'Scoreboard, logo, banner, poster' },
  { href: '/go-live', label: 'Go Live', hint: 'Preview and start streaming' },
  { href: '/live-control', label: 'Live Control', hint: 'Score, clock, toggles while live' },
];

export default function HomeScreen() {
  useEngineHello();
  const greeting = useEngineStore((s) => s.greeting);
  const greetingError = useEngineStore((s) => s.greetingError);
  const status = useEngineStore((s) => s.status);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.engineCard} testID="engine-card">
        <Text style={styles.cardLabel}>Engine</Text>
        {greeting ? (
          <Text style={[styles.greeting, { color: colors.ok }]}>{greeting}</Text>
        ) : (
          <Text style={[styles.greeting, { color: colors.accent }]}>
            {greetingError ?? 'loading…'}
          </Text>
        )}
        <Text style={styles.status}>
          status: {status.status}
          {status.message ? ` (${status.message})` : ''}
        </Text>
      </View>

      {NAV.map((item) => (
        <Link key={item.label} href={item.href} asChild>
          <Pressable style={({ pressed }) => [styles.navItem, pressed && styles.navItemPressed]}>
            <Text style={styles.navLabel}>{item.label}</Text>
            <Text style={styles.navHint}>{item.hint}</Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  engineCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardLabel: { color: colors.textMuted, fontSize: 12, textTransform: 'uppercase' },
  greeting: { fontSize: 22, fontWeight: '700' },
  status: { color: colors.textMuted, fontSize: 13 },
  navItem: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.md,
    minHeight: 64,
    justifyContent: 'center',
  },
  navItemPressed: { opacity: 0.7 },
  navLabel: { color: colors.text, fontSize: 18, fontWeight: '600' },
  navHint: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
});
