import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import {
  IconWell,
  Page,
  RedButton,
  ScreenHeader,
  kitStyles,
  type IconName,
} from '../components/kit';
import { formatLong, PlatformIcon, PLATFORM_COLORS } from '../features/platforms/components';
import { VideoSettingsSheets, type VideoSheet } from '../features/setup/VideoSettingsSheets';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { describeTarget, useLiveTargetStore, type LiveTarget } from '../store/liveTargetStore';
import { useMatchStore } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { bitrateFor, effectiveFps, QUALITY_PRESETS } from '../stream/quality';
import { colors, radius, spacing } from '../theme';
import { useT } from '../i18n';

/** Watch link to share before going live, when the platform gives one up front. */
function watchLink(t: LiveTarget): string | null {
  return t.kind === 'youtube' ? `https://youtu.be/${t.broadcastId}` : null;
}

function startTime(t: LiveTarget): number | null {
  if (t.kind === 'youtube' && t.scheduledStartTime) return Date.parse(t.scheduledStartTime);
  if (t.kind === 'facebook' && t.plannedStartTime) return t.plannedStartTime;
  return null;
}

/** Stream setup: what goes out (camera or test pattern) and the stream's tools; then Next. */
export default function SetupScreen() {
  const t = useT();
  const target = useLiveTargetStore((s) => s.target);
  const { quality, fps, orientation, source, setOrientation, setSource } = useLiveSettingsStore();
  const [sheet, setSheet] = useState<VideoSheet>(null);
  const overlays = useOverlayStore((s) => s.groups);
  const setup = useMatchStore((s) => s.setup);
  // Fits without scrolling: on its side, status and source on the left, tools on the right.
  const win = useWindowDimensions();
  const wide = win.width > win.height && win.width >= 560;
  const short = win.height < 740;

  if (!target) {
    return (
      <Page header={<ScreenHeader title={t('Stream setup')} />}>
        <Text style={kitStyles.muted}>{t('Choose where to go live first.')}</Text>
        <RedButton label={t('Choose a platform')} onPress={() => router.replace('/')} />
      </Page>
    );
  }
  const desc = describeTarget(target);
  const link = watchLink(target);
  const when = startTime(target);
  const preset = QUALITY_PRESETS[quality];
  const shown = overlays.filter((o) => o.visible).length;

  return (
    <View style={styles.root}>
      <Page
        fill
        maxWidth={wide ? 960 : 720}
        background="#1A1A1A"
        header={
          <ScreenHeader
            title={desc.title}
            right={
              <>
                {link ? (
                  <Pressable
                    onPress={() => void Share.share({ message: link, url: link })}
                    hitSlop={10}
                    accessibilityLabel={t('Share watch link')}
                    testID="setup-share"
                  >
                    <Ionicons name="share-outline" size={28} color={colors.text} />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => router.push('/settings')}
                  hitSlop={10}
                  accessibilityLabel={t('Settings')}
                >
                  <Ionicons name="settings-outline" size={28} color={colors.text} />
                </Pressable>
              </>
            }
          />
        }
        footer={
          <RedButton
            label={t('Next')}
            onPress={() => {
              // A new live is a new match (Undo on the live screen), unless a stream is running.
              if (!isStreamActive(useEngineStore.getState().status.status)) {
                useMatchStore.getState().startNewMatch();
              }
              router.push('/live');
            }}
            testID="setup-next"
          />
        }
        contentStyle={{ paddingHorizontal: 0, gap: 0 }}
      >
        {wide ? (
          <View style={styles.wideBody}>
            <View style={styles.wideLeft}>
              <View
                style={[
                  styles.status,
                  short && styles.statusShort,
                  wide && { marginHorizontal: 0 },
                ]}
                testID="setup-target"
              >
                <View style={styles.statusRow}>
                  <PlatformIcon
                    platform={desc.platform}
                    size={22}
                    color={PLATFORM_COLORS[desc.platform]}
                  />
                  <Text style={[styles.statusTitle, short && { fontSize: 18 }]}>
                    {t('Getting ready to stream')}
                  </Text>
                </View>
                <Text style={[styles.statusSub, short && { fontSize: 14 }]} numberOfLines={2}>
                  {when ? formatLong(when) : desc.detail}
                  {link ? ` · ${link.replace('https://', '')}` : ''}
                </Text>
              </View>
              <View style={styles.sources}>
                <SourceRow
                  icon="camera-outline"
                  color="#FFFFFF"
                  label={t('Camera')}
                  selected={source === 'camera'}
                  onPress={() => setSource('camera')}
                  testID="source-camera"
                  short={short}
                />
                <SourceRow
                  icon="color-palette-outline"
                  color="#A78BFA"
                  label={t('Test Pattern')}
                  selected={source === 'testPattern'}
                  onPress={() => setSource('testPattern')}
                  testID="source-testPattern"
                  short={short}
                />
              </View>
            </View>
            <View style={styles.wideRight}>
              <View style={styles.tools}>
                <Tool
                  short={short || wide}
                  label={orientation === 'landscape' ? t('Landscape') : t('Portrait')}
                  onPress={() =>
                    setOrientation(orientation === 'landscape' ? 'portrait' : 'landscape')
                  }
                  testID="setup-orientation"
                  glyph={
                    <View
                      style={[
                        styles.frameIcon,
                        orientation === 'landscape'
                          ? { width: 36, height: 22 }
                          : { width: 22, height: 34 },
                      ]}
                    />
                  }
                />
                <Tool
                  short={short || wide}
                  label={win.width < 400 || wide ? t('Quality') : t('Video Quality')}
                  sub={quality}
                  onPress={() => setSheet('quality')}
                  testID="setup-quality"
                  glyph={<BoxText text={preset.badge} />}
                />
                <Tool
                  short={short || wide}
                  label={t('FPS')}
                  sub={`${(bitrateFor(quality, fps) / 1000).toFixed(1)} Mbps`}
                  onPress={() => setSheet('fps')}
                  testID="setup-fps"
                  glyph={<BoxText text={String(effectiveFps(quality, fps))} />}
                />
                <Tool
                  short={short || wide}
                  label={t('Overlay')}
                  sub={`${shown} on`}
                  icon="layers-outline"
                  onPress={() => router.push('/overlays')}
                  testID="setup-overlays"
                />
                <Tool
                  short={short || wide}
                  label={t('Teams')}
                  sub={`${setup.home.code} v ${setup.away.code}`}
                  icon="people-outline"
                  onPress={() => router.push('/teams')}
                  testID="setup-teams"
                />
                <Tool
                  short={short || wide}
                  label={t('Links')}
                  sub={link ? t('Share') : t('After live')}
                  icon="link-outline"
                  onPress={link ? () => void Share.share({ message: link, url: link }) : undefined}
                  testID="setup-links"
                />
                <Tool
                  short={short || wide}
                  label={t('Stream keys')}
                  icon="key-outline"
                  onPress={() => router.push('/destinations')}
                />
                <Tool
                  short={short || wide}
                  label={t('Change')}
                  sub="event"
                  icon="swap-horizontal-outline"
                  onPress={() => router.back()}
                />
              </View>
            </View>
          </View>
        ) : (
          <>
            <View
              style={[styles.status, short && styles.statusShort, wide && { marginHorizontal: 0 }]}
              testID="setup-target"
            >
              <View style={styles.statusRow}>
                <PlatformIcon
                  platform={desc.platform}
                  size={22}
                  color={PLATFORM_COLORS[desc.platform]}
                />
                <Text style={[styles.statusTitle, short && { fontSize: 18 }]}>
                  {t('Getting ready to stream')}
                </Text>
              </View>
              <Text style={[styles.statusSub, short && { fontSize: 14 }]} numberOfLines={2}>
                {when ? formatLong(when) : desc.detail}
                {link ? ` · ${link.replace('https://', '')}` : ''}
              </Text>
            </View>
            <View style={[styles.sheet, short && styles.sheetShort]}>
              <View style={styles.sources}>
                <SourceRow
                  icon="camera-outline"
                  color="#FFFFFF"
                  label={t('Camera')}
                  selected={source === 'camera'}
                  onPress={() => setSource('camera')}
                  testID="source-camera"
                  short={short}
                />
                <SourceRow
                  icon="color-palette-outline"
                  color="#A78BFA"
                  label={t('Test Pattern')}
                  selected={source === 'testPattern'}
                  onPress={() => setSource('testPattern')}
                  testID="source-testPattern"
                  short={short}
                />
              </View>
              <View style={styles.tools}>
                <Tool
                  short={short || wide}
                  label={orientation === 'landscape' ? t('Landscape') : t('Portrait')}
                  onPress={() =>
                    setOrientation(orientation === 'landscape' ? 'portrait' : 'landscape')
                  }
                  testID="setup-orientation"
                  glyph={
                    <View
                      style={[
                        styles.frameIcon,
                        orientation === 'landscape'
                          ? { width: 36, height: 22 }
                          : { width: 22, height: 34 },
                      ]}
                    />
                  }
                />
                <Tool
                  short={short || wide}
                  label={win.width < 400 || wide ? t('Quality') : t('Video Quality')}
                  sub={quality}
                  onPress={() => setSheet('quality')}
                  testID="setup-quality"
                  glyph={<BoxText text={preset.badge} />}
                />
                <Tool
                  short={short || wide}
                  label={t('FPS')}
                  sub={`${(bitrateFor(quality, fps) / 1000).toFixed(1)} Mbps`}
                  onPress={() => setSheet('fps')}
                  testID="setup-fps"
                  glyph={<BoxText text={String(effectiveFps(quality, fps))} />}
                />
                <Tool
                  short={short || wide}
                  label={t('Overlay')}
                  sub={`${shown} on`}
                  icon="layers-outline"
                  onPress={() => router.push('/overlays')}
                  testID="setup-overlays"
                />
                <Tool
                  short={short || wide}
                  label={t('Teams')}
                  sub={`${setup.home.code} v ${setup.away.code}`}
                  icon="people-outline"
                  onPress={() => router.push('/teams')}
                  testID="setup-teams"
                />
                <Tool
                  short={short || wide}
                  label={t('Links')}
                  sub={link ? t('Share') : t('After live')}
                  icon="link-outline"
                  onPress={link ? () => void Share.share({ message: link, url: link }) : undefined}
                  testID="setup-links"
                />
                <Tool
                  short={short || wide}
                  label={t('Stream keys')}
                  icon="key-outline"
                  onPress={() => router.push('/destinations')}
                />
                <Tool
                  short={short || wide}
                  label={t('Change')}
                  sub="event"
                  icon="swap-horizontal-outline"
                  onPress={() => router.back()}
                />
              </View>
            </View>
          </>
        )}
      </Page>
      <VideoSettingsSheets open={sheet} onOpen={setSheet} />
    </View>
  );
}

function SourceRow({
  icon,
  color,
  label,
  selected,
  onPress,
  testID,
  short,
}: {
  short?: boolean;
  icon: IconName;
  color: string;
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      testID={testID}
      style={({ pressed }) => [styles.source, pressed && { backgroundColor: colors.surface }]}
    >
      <IconWell icon={icon} color={color} size={short ? 40 : 48} />
      <Text style={[styles.sourceLabel, short && { fontSize: 16 }]} numberOfLines={2}>
        {label}
      </Text>
      <View style={[styles.radio, selected && styles.radioOn]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
    </Pressable>
  );
}

function Tool({
  label,
  sub,
  icon,
  glyph,
  onPress,
  testID,
  short,
}: {
  short?: boolean;
  label: string;
  sub?: string;
  icon?: IconName;
  glyph?: React.ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}: ${sub}` : label}
      testID={testID}
      style={({ pressed }) => [styles.tool, short && styles.toolShort, pressed && { opacity: 0.6 }]}
    >
      <View style={[styles.toolGlyph, short && { height: 32 }]}>
        {glyph ??
          (icon ? <Ionicons name={icon} size={short ? 28 : 34} color={colors.text} /> : null)}
      </View>
      <Text style={styles.toolLabel} numberOfLines={1}>
        {label}
      </Text>
      {sub ? (
        <Text style={styles.toolSub} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

function BoxText({ text }: { text: string }) {
  return (
    <View style={styles.boxText}>
      <Text style={styles.boxTextLabel}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1A1A1A' },
  status: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  statusShort: { padding: spacing.md, gap: spacing.xs },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statusTitle: { color: colors.text, fontSize: 21, fontWeight: '700' },
  statusSub: { color: colors.textMuted, fontSize: 16 },
  sheet: {
    marginTop: spacing.lg,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    gap: spacing.xl,
    flexGrow: 1,
  },
  sheetShort: { marginTop: spacing.md, paddingTop: spacing.md, gap: spacing.sm },
  wideBody: { flexDirection: 'row', gap: spacing.lg, paddingHorizontal: spacing.lg },
  wideLeft: { flex: 1, gap: spacing.sm },
  wideRight: { flex: 1.25 },
  // Camera and Test Pattern side by side.
  sources: { flexDirection: 'row', gap: spacing.md },
  source: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  sourceLabel: { flex: 1, color: colors.text, fontSize: 18 },
  radio: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#4A1010',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent },
  tools: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#0A0A0A',
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    rowGap: spacing.md,
  },
  tool: { width: '25%', alignItems: 'center', gap: 6, paddingVertical: spacing.sm },
  toolShort: { gap: 4, paddingVertical: 4 },
  toolGlyph: { height: 40, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { color: colors.text, fontSize: 14 },
  toolSub: { color: colors.textMuted, fontSize: 12, marginTop: -4 },
  frameIcon: { borderWidth: 2, borderColor: colors.text, borderRadius: 3 },
  boxText: {
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  boxTextLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
});
