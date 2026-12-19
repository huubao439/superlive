import { Link, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, SectionTitle } from '../components/ui';
import { engine } from '../engine';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useDestinationStore } from '../store/destinationStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useActivePreset } from '../store/presetStore';
import { PLATFORM_LABELS } from '../stream/destinations';
import { QUALITY_PRESETS } from '../stream/quality';
import { colors, spacing } from '../theme';

const NAV: { href: Href; label: string; hint: string }[] = [
  { href: '/destinations', label: 'Destinations', hint: 'YouTube, Facebook, custom RTMP' },
  {
    href: '/overlay-editor',
    label: 'Overlay Editor',
    hint: 'Scoreboard, logo, banner, ticker, poster',
  },
  { href: '/live-control', label: 'Live Control', hint: 'Score, clock, toggles while live' },
];

export default function HomeScreen() {
  const greeting = useEngineStore((s) => s.greeting);
  const greetingError = useEngineStore((s) => s.greetingError);
  const status = useEngineStore((s) => s.status);
  const preset = useActivePreset();
  const destination = useDestinationStore((s) => s.destinations.find((d) => d.id === s.selectedId));
  const quality = useLiveSettingsStore((s) => s.quality);
  const live = isStreamActive(status.status);

  // Home is not a preview screen: release the camera unless a stream is running.
  useFocusEffect(
    useCallback(() => {
      if (!isStreamActive(useEngineStore.getState().status.status)) void engine.stopPreview();
    }, []),
  );

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <SectionTitle>Next stream</SectionTitle>
        <Row label="Overlay preset" value={preset.name} />
        <Row
          label="Destination"
          value={
            destination
              ? `${destination.name} · ${PLATFORM_LABELS[destination.platform]}`
              : 'None yet: add one'
          }
          warn={!destination}
        />
        <Row label="Quality" value={QUALITY_PRESETS[quality].label} />
        {live ? (
          <Button
            label="● Back to Live Control"
            variant="danger"
            size="xl"
            onPress={() => router.push('/live-control')}
            testID="home-live-control"
          />
        ) : (
          <Button
            label="Go Live"
            variant="danger"
            size="xl"
            onPress={() => router.push('/go-live')}
            testID="home-go-live"
          />
        )}
      </Card>

      {NAV.map((item) => (
        <Link key={item.label} href={item.href} asChild>
          <Pressable style={({ pressed }) => [styles.navItem, pressed && styles.navItemPressed]}>
            <Text style={styles.navLabel}>{item.label}</Text>
            <Text style={styles.navHint}>{item.hint}</Text>
          </Pressable>
        </Link>
      ))}

      <View style={styles.engine} testID="engine-card">
        <Text style={[styles.engineText, { color: greeting ? colors.ok : colors.accent }]}>
          Engine: {greeting ?? greetingError ?? 'loading…'}
        </Text>
        <Text style={styles.engineText}>
          status: {status.status}
          {status.message ? ` (${status.message})` : ''}
        </Text>
      </View>
    </ScrollView>
  );
}

function Row({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, warn && { color: colors.warn }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  rowLabel: { color: colors.textMuted, fontSize: 15 },
  rowValue: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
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
  engine: { paddingHorizontal: spacing.xs, gap: 2 },
  engineText: { color: colors.textMuted, fontSize: 12 },
});
