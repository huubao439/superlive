import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassIcon, Page, ScreenHeader, kitStyles } from '../components/kit';
import { engine } from '../engine';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useFacebookStore } from '../store/facebookStore';
import { useMatchStore } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { colors, radius, spacing } from '../theme';

/** Start: choose where to go live. Overlays and teams are one tap away. */
/** Horizontal lockup (assets/logo-horizontal.png, 568 x 120 at @3x). */
const LOGO = require('../../assets/logo-horizontal.png');

export default function HomeScreen() {
  const greeting = useEngineStore((s) => s.greeting);
  const greetingError = useEngineStore((s) => s.greetingError);
  const status = useEngineStore((s) => s.status);
  const ytOpen = useYouTubeStore((s) => s.current);
  const fbOpen = useFacebookStore((s) => s.current);
  const ytLast = useYouTubeStore((s) => s.last);
  const fbLast = useFacebookStore((s) => s.last);
  const overlays = useOverlayStore((s) => s.groups);
  const setup = useMatchStore((s) => s.setup);
  const live = isStreamActive(status.status);
  const open = ytOpen ?? fbOpen;
  const shown = overlays.filter((o) => o.visible).length;

  // Home is not a preview screen: release the camera unless a stream is running.
  useFocusEffect(
    useCallback(() => {
      if (!isStreamActive(useEngineStore.getState().status.status)) void engine.stopPreview();
    }, []),
  );

  const candidates = [
    ytLast ? { ...ytLast, url: ytLast.watchUrl as string | undefined } : null,
    fbLast ? { ...fbLast, url: fbLast.permalinkUrl } : null,
  ].filter((x) => x !== null);
  const last = candidates.sort((a, b) => b.endedAt - a.endedAt)[0];

  return (
    <Page
      header={
        <ScreenHeader
          back={false}
          leading={
            <Image
              source={LOGO}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="SuperLive"
              testID="home-logo"
            />
          }
          title="Live Stream"
          right={
            <GlassIcon
              icon="settings-outline"
              label="Settings"
              size={56}
              onPress={() => router.push('/settings')}
              testID="home-settings"
            />
          }
        />
      }
    >
      {live || open ? (
        <Pressable
          onPress={() => router.push('/live')}
          style={({ pressed }) => [styles.liveCard, pressed && { opacity: 0.8 }]}
          testID="home-open-live"
        >
          <View style={styles.liveDot} />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveTitle}>
              {live ? 'You are live' : 'A broadcast is still open'}
            </Text>
            <Text style={kitStyles.muted} numberOfLines={1}>
              {open?.title ?? 'Stream running'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => router.push('/overlays')}
        style={({ pressed }) => [styles.hero, pressed && { opacity: 0.85 }]}
        testID="home-overlays"
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.heroTitle}>Overlays & Scoreboard</Text>
          <Text style={styles.heroText}>
            {overlays.length} overlays · {shown} on · {setup.home.code} vs {setup.away.code}
          </Text>
          <View style={styles.heroBtn}>
            <Text style={styles.heroBtnText}>Design now</Text>
          </View>
        </View>
        <View style={styles.heroArt}>
          <View style={[styles.artBar, { backgroundColor: setup.home.color }]} />
          <Text style={styles.artScore}>0 - 0</Text>
          <View style={[styles.artBar, { backgroundColor: setup.away.color }]} />
        </View>
      </Pressable>

      <View style={styles.grid}>
        <Tile
          label="YouTube"
          bg="#140000"
          href="/youtube"
          testID="home-youtube"
          icon={
            <View style={styles.ytLogo}>
              <Ionicons name="play" size={34} color="#fff" />
            </View>
          }
        />
        <Tile
          label="Facebook"
          bg="#000A1C"
          href="/facebook"
          testID="home-facebook"
          icon={<Ionicons name="logo-facebook" size={64} color={colors.facebook} />}
        />
        <Tile
          label="RTMP"
          bg="#161616"
          href={{ pathname: '/destinations', params: { platform: 'custom' } }}
          testID="home-rtmp"
          icon={<Ionicons name="videocam-outline" size={60} color="#9A9A9A" />}
        />
        <Tile
          label="Teams"
          bg="#0B1410"
          href="/teams"
          testID="home-teams"
          icon={<Ionicons name="people-outline" size={56} color={colors.teal} />}
        />
      </View>

      {last && !live && !open ? (
        <View style={styles.last}>
          <Text style={kitStyles.sectionLabel}>Last broadcast</Text>
          <Text style={styles.lastTitle} numberOfLines={2}>
            {last.title}
          </Text>
          {last.outcome === 'notLive' ? (
            <Text style={kitStyles.muted}>
              It never went live; the event is still there to use again.
            </Text>
          ) : last.url ? (
            <Pressable onPress={() => void Linking.openURL(last.url!)}>
              <Text style={styles.link} testID="home-last-url">
                {last.url}
              </Text>
            </Pressable>
          ) : null}
          {last.message ? (
            <Text style={[kitStyles.muted, { color: colors.warn }]}>{last.message}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.engine} testID="engine-card">
        <Text style={[styles.engineText, { color: greeting ? colors.ok : colors.accent }]}>
          Engine: {greeting ?? greetingError ?? 'loading…'}
        </Text>
        <Text style={styles.engineText}>
          status: {status.status}
          {status.message ? ` (${status.message})` : ''}
        </Text>
      </View>
    </Page>
  );
}

function Tile({
  label,
  bg,
  icon,
  href,
  testID,
}: {
  label: string;
  bg: string;
  icon: React.ReactNode;
  href: Href;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.tileWrap, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.tile, { backgroundColor: bg }]}>{icon}</View>
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  logo: { height: 34, width: (34 * 568) / 120 },
  liveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.accent,
    padding: spacing.lg,
  },
  liveDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
  liveTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroTitle: { color: colors.text, fontSize: 24, fontWeight: '800' },
  heroText: { color: colors.text, fontSize: 15 },
  heroBtn: {
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
  heroBtnText: { color: colors.text, fontSize: 17, fontWeight: '700' },
  heroArt: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E0E10',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 6,
    transform: [{ rotate: '-4deg' }],
  },
  artBar: { width: 26, height: 18, borderRadius: 3 },
  artScore: { color: '#fff', fontWeight: '900', fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, rowGap: spacing.md },
  tileWrap: { flexBasis: '45%', flexGrow: 1, alignItems: 'center', gap: spacing.md },
  tile: {
    width: '100%',
    aspectRatio: 2 / 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { color: colors.text, fontSize: 18 },
  ytLogo: {
    width: 76,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#FF0000',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  last: { gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  lastTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  link: { color: colors.link, fontSize: 15, fontWeight: '600' },
  engine: { gap: 2, marginTop: spacing.md },
  engineText: { color: colors.textMuted, fontSize: 12 },
});
