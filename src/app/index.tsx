import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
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
import { stopLive } from '../live/controller';
import { interruptedLive } from '../live/resume';
import { confirm } from '../lib/confirm';
import { useAppStore } from '../store/appStore';
import { useLiveSessionStore } from '../store/liveSessionStore';
import { describeTarget, useLiveTargetStore } from '../store/liveTargetStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { colors, radius, spacing } from '../theme';
import { useT } from '../i18n';

/** Horizontal lockup (assets/logo-horizontal.png, 568 x 120 at @3x). */
const LOGO = require('../../assets/logo-horizontal.png');

/**
 * Start: choose where to go live. Overlays and teams are one tap away. Fits the screen without
 * scrolling: the platform tiles share whatever height is left; on its side the overlays card sits
 * left of the tiles.
 */

export default function HomeScreen() {
  const t = useT();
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
  const saved = useLiveSessionStore((s) => s.target);
  // A live cut short by the app closing or crashing: offer to resume it or end the broadcast.
  const cut = interruptedLive({ streaming: live, saved, youtube: ytOpen, facebook: fbOpen });
  const shown = overlays.filter((o) => o.visible).length;
  const onboarded = useAppStore((s) => s.onboarded);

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

  const endCut = async () => {
    if (cut && cut.kind !== 'key') {
      const ok = await confirm(
        t('End the broadcast?'),
        t('Viewers see that the stream has ended. The recording stays on your channel / Page.'),
        t('End broadcast'),
      );
      if (!ok) return;
    }
    await stopLive();
  };

  // First launch: the intro (language, how it works, camera access).
  if (!onboarded) return <Redirect href="/welcome" />;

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
              accessibilityLabel={t('SuperLive')}
              testID="home-logo"
            />
          }
          title={wide ? undefined : t('Live Stream')}
          right={
            <GlassIcon
              icon="settings-outline"
              label={t('Settings')}
              size={56}
              onPress={() => router.push('/settings')}
              testID="home-settings"
            />
          }
        />
      }
    >
      {live ? (
        <Pressable
          onPress={() => router.push('/live')}
          style={({ pressed }) => [styles.liveCard, pressed && { opacity: 0.8 }]}
          testID="home-open-live"
        >
          <View style={styles.liveDot} />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveTitle}>{t('You are live')}</Text>
            <Text style={kitStyles.muted} numberOfLines={1}>
              {open?.title ?? t('Stream running')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
      ) : cut ? (
        <View
          style={[styles.liveCard, styles.cutCard, wide && styles.cutCardWide]}
          testID="home-resume"
        >
          <View style={[styles.cutHead, wide && { flex: 1 }]}>
            <View style={[styles.liveDot, { backgroundColor: colors.warn }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle} numberOfLines={1}>
                {t('Your live was cut short')}
              </Text>
              <Text style={kitStyles.muted} numberOfLines={1}>
                {describeTarget(cut).title}
              </Text>
            </View>
          </View>
          <View style={styles.cutButtons}>
            <Pressable
              onPress={() => void endCut()}
              hitSlop={6}
              style={styles.cutEnd}
              testID="home-resume-end"
            >
              <Text style={styles.cutEndText}>{cut.kind === 'key' ? t('Dismiss') : t('End')}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                useLiveTargetStore.getState().setTarget(cut);
                router.push('/live');
              }}
              style={styles.cutResume}
              testID="home-resume-go"
            >
              <Text style={styles.cutResumeText}>{t('Resume')}</Text>
            </Pressable>
          </View>
        </View>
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
                {t('Overlays & Scoreboard')}
              </Text>
              <Text style={styles.heroText}>
                {t('{n} overlays · {shown} on · {home} vs {away}', {
                  n: overlays.length,
                  shown,
                  home: setup.home.code,
                  away: setup.away.code,
                })}
              </Text>
              <View style={[styles.heroBtn, small && styles.heroBtnSmall]}>
                <Text style={[styles.heroBtnText, small && { fontSize: 15 }]}>
                  {t('Design now')}
                </Text>
              </View>
            </View>
            <View style={styles.heroArt}>
              <View style={[styles.artBar, { backgroundColor: setup.home.color }]} />
              <Text style={styles.artScore}>0 - 0</Text>
              <View style={[styles.artBar, { backgroundColor: setup.away.color }]} />
            </View>
          </Pressable>

          {last && !live && !cut ? (
            <View style={styles.last}>
              <Text style={kitStyles.sectionLabel}>{t('Last broadcast')}</Text>
              <Text style={styles.lastTitle} numberOfLines={1}>
                {last.title}
              </Text>
              {last.outcome === 'notLive' ? (
                <Text style={kitStyles.muted} numberOfLines={short ? 1 : 2}>
                  {t('It never went live; the event is still there to use again.')}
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
              label={t('YouTube')}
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
              label={t('Facebook')}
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
              label={t('RTMP')}
              bg="#161616"
              href={{ pathname: '/destinations', params: { platform: 'custom' } }}
              testID="home-rtmp"
              icon={<Ionicons name="videocam-outline" size={small ? 46 : 60} color="#9A9A9A" />}
            />
            <Tile
              small={small}
              label={t('Teams')}
              bg="#0B1410"
              href="/team-list"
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
  cutCard: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  cutCardWide: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cutHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cutButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cutEnd: { paddingHorizontal: spacing.sm, paddingVertical: 8 },
  cutEndText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  cutResume: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  cutResumeText: { color: '#fff', fontSize: 15, fontWeight: '800' },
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
