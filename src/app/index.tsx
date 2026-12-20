import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback } from 'react';
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { GlassIcon, Page, ScreenHeader, kitStyles } from '../components/kit';
import { engine } from '../engine';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useFacebookStore } from '../store/facebookStore';
import { useMatchStore } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { colors, radius, spacing } from '../theme';

/** Horizontal lockup (assets/logo-horizontal.png, 568 x 120 at @3x). */
const LOGO = require('../../assets/logo-horizontal.png');

/**
 * Start: choose where to go live. Overlays and teams are one tap away. Fits the screen without
 * scrolling: the platform tiles share whatever height is left; on its side the overlays card sits
 * left of the tiles.
 */

export default function HomeScreen() {
  const status = useEngineStore((s) => s.status);
  const win = useWindowDimensions();
  const wide = win.width > win.height && win.width >= 560;
  const short = win.height < 740;
  const small = win.height < 700 || wide;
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
      fill
      maxWidth={wide ? 900 : 640}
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
          title={wide ? undefined : 'Live Stream'}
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

      <View style={[styles.body, wide && styles.bodyWide]}>
        <View style={wide ? styles.leftCol : styles.topCol}>
          <Pressable
            onPress={() => router.push('/overlays')}
            style={({ pressed }) => [
              styles.hero,
              small && styles.heroSmall,
              wide && { flex: 1 },
              pressed && { opacity: 0.85 },
            ]}
            testID="home-overlays"
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.heroTitle, small && styles.heroTitleSmall]}>
                Overlays & Scoreboard
              </Text>
              <Text style={styles.heroText}>
                {overlays.length} overlays · {shown} on · {setup.home.code} vs {setup.away.code}
              </Text>
              <View style={[styles.heroBtn, small && styles.heroBtnSmall]}>
                <Text style={[styles.heroBtnText, small && { fontSize: 15 }]}>Design now</Text>
              </View>
            </View>
            <View style={styles.heroArt}>
              <View style={[styles.artBar, { backgroundColor: setup.home.color }]} />
              <Text style={styles.artScore}>0 - 0</Text>
              <View style={[styles.artBar, { backgroundColor: setup.away.color }]} />
            </View>
          </Pressable>

          {last && !live && !open ? (
            <View style={styles.last}>
              <Text style={kitStyles.sectionLabel}>Last broadcast</Text>
              <Text style={styles.lastTitle} numberOfLines={1}>
                {last.title}
              </Text>
              {last.outcome === 'notLive' ? (
                <Text style={kitStyles.muted} numberOfLines={short ? 1 : 2}>
                  It never went live; the event is still there to use again.
                </Text>
              ) : last.url ? (
                <Pressable onPress={() => void Linking.openURL(last.url!)}>
                  <Text style={styles.link} numberOfLines={1} testID="home-last-url">
                    {last.url}
                  </Text>
                </Pressable>
              ) : null}
              {last.message ? (
                <Text
                  style={[kitStyles.muted, { color: colors.warn }]}
                  numberOfLines={short ? 1 : 3}
                >
                  {last.message}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.grid}>
          <View style={styles.gridRow}>
            <Tile
              small={small}
              label="YouTube"
              bg="#140000"
              href="/youtube"
              testID="home-youtube"
              icon={
                <View style={[styles.ytLogo, small && styles.ytLogoSmall]}>
                  <Ionicons name="play" size={small ? 26 : 34} color="#fff" />
                </View>
              }
            />
            <Tile
              small={small}
              label="Facebook"
              bg="#000A1C"
              href="/facebook"
              testID="home-facebook"
              icon={
                <Ionicons name="logo-facebook" size={small ? 48 : 64} color={colors.facebook} />
              }
            />
          </View>
          <View style={styles.gridRow}>
            <Tile
              small={small}
              label="RTMP"
              bg="#161616"
              href={{ pathname: '/destinations', params: { platform: 'custom' } }}
              testID="home-rtmp"
              icon={<Ionicons name="videocam-outline" size={small ? 46 : 60} color="#9A9A9A" />}
            />
            <Tile
              small={small}
              label="Teams"
              bg="#0B1410"
              href="/teams"
              testID="home-teams"
              icon={<Ionicons name="people-outline" size={small ? 44 : 56} color={colors.teal} />}
            />
          </View>
        </View>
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
  small,
}: {
  small?: boolean;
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
      <Text style={[styles.tileLabel, small && styles.tileLabelSmall]}>{label}</Text>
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
  body: { flex: 1, gap: spacing.md },
  bodyWide: { flexDirection: 'row', gap: spacing.lg },
  topCol: { gap: spacing.md },
  leftCol: { flex: 1, gap: spacing.sm },
  // The tiles share the height that is left (capped so tall phones keep a 2:1 tile).
  grid: { flex: 1.3, gap: spacing.md, minHeight: 180 },
  gridRow: { flex: 1, maxHeight: 200, flexDirection: 'row', gap: spacing.lg },
  tileWrap: { flex: 1, alignItems: 'center', gap: spacing.sm },
  tile: {
    width: '100%',
    flex: 1,
    minHeight: 56,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { color: colors.text, fontSize: 18 },
  tileLabelSmall: { fontSize: 15 },
  heroSmall: { padding: spacing.md },
  heroTitleSmall: { fontSize: 20 },
  heroBtnSmall: { marginTop: spacing.sm, paddingVertical: 8 },
  ytLogoSmall: { width: 58, height: 42, borderRadius: 11 },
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
});
