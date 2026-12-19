import { Link, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, SectionTitle } from '../components/ui';
import { engine } from '../engine';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useDestinationStore } from '../store/destinationStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useActivePreset } from '../store/presetStore';
import { useYouTubeStore, YOUTUBE_ACCOUNT_DESTINATION } from '../store/youtubeStore';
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
  const selectedId = useDestinationStore((s) => s.selectedId);
  const ytAccount = useYouTubeStore((s) => s.account);
  const lastYouTube = useYouTubeStore((s) => s.last);
  const openYouTube = useYouTubeStore((s) => s.current);
  const ytSelected = selectedId === YOUTUBE_ACCOUNT_DESTINATION && ytAccount !== null;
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
            ytSelected
              ? `${ytAccount.title} · YouTube (new broadcast)`
              : destination
                ? `${destination.name} · ${PLATFORM_LABELS[destination.platform]}`
                : 'None yet: add one'
          }
          warn={!destination && !ytSelected}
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

      {openYouTube && !live ? (
        <Card>
          <SectionTitle>YouTube broadcast still open</SectionTitle>
          <Text style={styles.rowValue} numberOfLines={2}>
            {openYouTube.title}
          </Text>
          <Text style={styles.rowLabel}>
            Viewers are waiting on {openYouTube.watchUrl}. Retry the stream or end the broadcast.
          </Text>
          <Button
            label="Open Live Control"
            variant="primary"
            size="lg"
            onPress={() => router.push('/live-control')}
            testID="home-open-yt"
          />
        </Card>
      ) : null}

      {lastYouTube && !live && !openYouTube ? (
        <Card>
          <SectionTitle>Last YouTube broadcast</SectionTitle>
          <Text style={styles.rowValue} numberOfLines={2}>
            {lastYouTube.title}
          </Text>
          {lastYouTube.outcome === 'deleted' ? (
            <Text style={styles.rowLabel}>It never went live, so it was removed from YouTube.</Text>
          ) : (
            <Pressable onPress={() => void Linking.openURL(lastYouTube.watchUrl)}>
              <Text style={styles.link} testID="home-last-yt-url">
                {lastYouTube.watchUrl}
              </Text>
            </Pressable>
          )}
          {lastYouTube.message ? (
            <Text style={[styles.rowLabel, { color: colors.warn }]}>{lastYouTube.message}</Text>
          ) : null}
        </Card>
      ) : null}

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
  link: { color: colors.primary, fontSize: 15, fontWeight: '600' },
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
