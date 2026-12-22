import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '../components/Glass';
import { GlassIcon as RoundIcon, RedSwitch, type IconName } from '../components/kit';
import { Button, Segmented, Stepper } from '../components/ui';
import { engine, EnginePreview } from '../engine';
import { FacebookSignInRequiredError } from '../facebook/errors';
import { useFacebookStore } from '../store/facebookStore';
import { BroadcastBanner } from '../features/live/BroadcastBanner';
import { FacebookLiveSheets } from '../features/live/FacebookLiveSheets';
import { ViewerCount } from '../features/live/ViewerCount';
import { CameraGestures, MAX_ZOOM, MIN_ZOOM } from '../features/live/CameraGestures';
import { DraggablePanel, type PanelBounds } from '../features/live/DraggablePanel';
import { restartCamera } from '../features/live/previewHealth';
import { useWatchLink } from '../live/useWatchLink';
import { useEnginePreview } from '../features/live/useEnginePreview';
import { useOrientationLock } from '../features/live/useOrientationLock';
import { confirm } from '../lib/confirm';
import { hasOpenBroadcast, startLive, stopLive } from '../live/controller';
import { elapsedMs, formatClock, parseMmSs, PERIODS } from '../match/clock';
import { useNow } from '../hooks/useNow';
import { DEFAULT_SCOREBOARD_COLORS } from '../overlay/defaults';
import { scoreOnAir } from '../overlay/layers';
import { scoreboardSetup } from '../overlay/scoreboardTeams';
import { otsvSettings } from '../overlay/otsv';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useLiveTargetStore } from '../store/liveTargetStore';
import { useMatchStore, type Side } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { QUALITY_PRESETS } from '../stream/quality';
import { bitrateWarning, deviceWarnings, type Warning } from '../stream/reliability';
import { colors, spacing } from '../theme';
import { mark, useT } from '../i18n';

const STATUS_LABEL = {
  idle: mark('PREVIEW'),
  connecting: mark('CONNECTING…'),
  live: '●',
  reconnecting: mark('RECONNECTING…'),
  failed: mark('FAILED'),
  stopped: mark('STOPPED'),
};

type Panel = 'overlays' | 'match' | null;

const ZOOM_STEP = 0.5;

/**
 * Full-screen live view: the camera fills the screen and controls float over it. Top: stream
 * stats (left), the stream timer (centre), share / match / overlays / close (right). Bottom: the
 * match buttons (left, only with a score on air, movable), flash, mic, GO LIVE and camera switch
 * (centre), zoom (right). Tap the picture to focus, pinch to zoom.
 */
export default function LiveScreen() {
  const t = useT();
  const config = useEnginePreview();
  const orientation = useLiveSettingsStore((s) => s.orientation);
  const quality = useLiveSettingsStore((s) => s.quality);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  // Upright phone: stats move under the top buttons and zoom stands on the right.
  const narrow = win.width < 560;
  // Small phone on its side: no room beside the timer, the viewer count goes under the badges.
  const tight = !narrow && win.width < 760;
  const compact = win.height < 420 || win.width < 360;
  const btn = compact ? 44 : narrow ? 46 : 52;
  const gap = compact || narrow ? spacing.md : spacing.lg;
  const status = useEngineStore((s) => s.status);
  const stats = useEngineStore((s) => s.stats);
  const device = useEngineStore((s) => s.device);
  const sentBytes = useEngineStore((s) => s.sentBytes);
  const target = useLiveTargetStore((s) => s.target);
  const overlays = useOverlayStore((s) => s.groups);
  const [panel, setPanel] = useState<Panel>(null);
  const [muted, setMuted] = useState(false);
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [fbSheet, setFbSheet] = useState<'start' | 'status' | null>(null);
  const preview = useEngineStore((s) => s.preview);
  const active = isStreamActive(status.status);

  const lowered = active ? bitrateWarning(stats, config.bitrateKbps) : null;
  const warnings: Warning[] = [...deviceWarnings(device), ...(lowered ? [lowered] : [])];
  const shown = overlays.filter((o) => o.visible).length;
  const link = useWatchLink(target);

  const goLive = async (mode?: 'now' | 'wait') => {
    if (!target) return;
    // A scheduled Facebook match: on air at once, or a private preview until kick-off?
    const early =
      target.kind === 'facebook' &&
      target.scheduled &&
      (!target.plannedStartTime || target.plannedStartTime > Date.now());
    if (early && !mode && !hasOpenBroadcast()) {
      setFbSheet('start');
      return;
    }
    setFbSheet(null);
    setNeedsSignIn(false);
    setError(null);
    setStarting(true);
    try {
      await startLive(target, mode);
    } catch (e) {
      setNeedsSignIn(e instanceof FacebookSignInRequiredError);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  // Back to the event's page (setup), not the list of events.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/setup'));

  const stop = async () => {
    const inPreview = useFacebookStore.getState().current?.phase === 'preview';
    const detail = inPreview
      ? t('This is a private preview. The match stays scheduled on Facebook.')
      : hasOpenBroadcast()
        ? t('The broadcast ends for all viewers. The recording stays on your channel / Page.')
        : t('The stream ends for all viewers.');
    if (!(await confirm(t('Stop stream?'), detail, t('End stream')))) return;
    await stopLive();
    leave();
  };

  const close = async () => {
    if (active) {
      await stop();
      return;
    }
    leave();
  };

  const toggleMute = () => {
    engine.setMicMuted(!muted);
    setMuted(!muted);
  };
  const toggleTorch = () => {
    engine.setTorch(!torch);
    setTorch(!torch);
  };
  const changeZoom = useCallback((next: number) => {
    const z = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)) * 10) / 10;
    engine.setZoom(z);
    setZoom(z);
  }, []);
  const pinchZoom = useCallback((z: number) => {
    engine.setZoom(z);
    setZoom(z);
  }, []);

  const statusTint =
    status.status === 'live'
      ? 'rgba(255,31,31,0.45)'
      : status.status === 'reconnecting'
        ? 'rgba(178,106,0,0.5)'
        : status.status === 'failed'
          ? 'rgba(139,30,43,0.55)'
          : undefined;
  const battery = device?.batteryLevel != null ? `${Math.round(device.batteryLevel * 100)}%` : null;
  const kbpsText =
    status.status === 'reconnecting'
      ? status.secondsLeft !== undefined
        ? t('no signal · attempt {n} · {s} s left', {
            n: status.attempt ?? 1,
            s: status.secondsLeft,
          })
        : t('no signal · attempt {n}', { n: status.attempt ?? 1 })
      : `${active && stats ? stats.bitrateKbps : 0} Kbps`;

  const side = { left: insets.left + spacing.md, right: insets.right + spacing.md };
  // The top bar sits close to the screen edges.
  const topY = insets.top + 6;
  const topSide = { left: insets.left + spacing.sm, right: insets.right + spacing.sm };
  const bottomY = insets.bottom + spacing.sm;
  // Bottom bar height (GO LIVE + its ring) and the top rows, for laying out the rest.
  const barH = compact ? 72 : 88;
  const topH = narrow ? (active && hasOpenBroadcast() ? 118 : 84) : 48;

  const chips = (
    <View style={[styles.chips, narrow && styles.chipsNarrow]} pointerEvents="box-none">
      {battery ? (
        <Chip
          icon={device?.charging ? 'flash' : 'battery-half'}
          text={battery}
          testID="live-battery"
        />
      ) : null}
      <Chip text={`${QUALITY_PRESETS[quality].badge} ${config.fps} FPS`} testID="live-quality" />
      <Chip text={kbpsText} testID="live-stats" />
      {active ? <Chip icon="arrow-up" text={formatBytes(sentBytes)} testID="live-data" /> : null}
    </View>
  );
  const timer = (
    <Glass style={styles.timer} tint={statusTint} testID="live-status">
      <Text
        style={[styles.timerText, (compact || narrow) && styles.timerTextCompact]}
        numberOfLines={1}
      >
        {status.status === 'idle' || status.status === 'stopped'
          ? ''
          : `${t(STATUS_LABEL[status.status])}  `}
        {formatDuration(active ? (stats?.durationSec ?? 0) : 0)}
      </Text>
    </Glass>
  );
  const topButtons = (
    <View style={[styles.topButtons, { gap }]}>
      {link ? (
        <RoundIcon
          icon="share-outline"
          label={t('Share watch link')}
          size={btn}
          onPress={() => void Share.share({ message: link, url: link })}
          testID="live-share"
        />
      ) : null}
      <RoundIcon
        icon="football-outline"
        label={t('Match')}
        size={btn}
        onPress={() => setPanel(panel === 'match' ? null : 'match')}
        active={panel === 'match'}
        testID="live-match"
      />
      <RoundIcon
        icon="layers"
        label={t('Overlays')}
        size={btn}
        badge={String(shown)}
        onPress={() => setPanel(panel === 'overlays' ? null : 'overlays')}
        active={panel === 'overlays'}
        testID="live-overlays"
      />
      <RoundIcon
        icon="close"
        label={active ? t('End stream') : t('Close')}
        size={btn}
        onPress={() => void close()}
        testID="live-back"
      />
    </View>
  );

  return (
    <View style={styles.root}>
      <EnginePreview style={StyleSheet.absoluteFill} />
      <CameraGestures
        zoom={zoom}
        onZoom={pinchZoom}
        aspect={orientation === 'portrait' ? 9 / 16 : 16 / 9}
      />

      {/* Top */}
      {narrow ? (
        <View style={[styles.topNarrow, { top: topY, ...topSide }]} pointerEvents="box-none">
          <View style={styles.topRow} pointerEvents="box-none">
            <View style={styles.timerGroup} pointerEvents="box-none">
              {timer}
            </View>
            {topButtons}
          </View>
          {active ? (
            <View style={styles.timerGroup} pointerEvents="box-none">
              <BroadcastBanner streamActive pill onPress={() => setFbSheet('status')} />
              <ViewerCount />
            </View>
          ) : null}
          {chips}
        </View>
      ) : (
        <>
          <View
            style={[styles.topLeft, { top: topY, left: topSide.left }]}
            pointerEvents="box-none"
          >
            {chips}
            {tight && active ? <ViewerCount /> : null}
          </View>
          <View style={[styles.topCenter, { top: topY }]} pointerEvents="box-none">
            <View style={[styles.topCenterSide, styles.topCenterLeft]} pointerEvents="box-none">
              {active && !tight ? <ViewerCount /> : null}
            </View>
            {timer}
            <View style={[styles.topCenterSide, styles.topCenterRight]} pointerEvents="box-none">
              {active ? (
                <BroadcastBanner streamActive pill onPress={() => setFbSheet('status')} />
              ) : null}
            </View>
          </View>
          <View
            style={[styles.topRight, { top: topY, right: side.right }]}
            pointerEvents="box-none"
          >
            {topButtons}
          </View>
        </>
      )}

      {/* Messages */}
      <View
        style={[
          styles.messages,
          {
            top: topY + topH + spacing.sm,
            left: insets.left + (narrow ? spacing.md : 120),
            right: insets.right + (narrow ? spacing.md : 120),
          },
        ]}
        pointerEvents="box-none"
      >
        {active ? null : <BroadcastBanner streamActive={false} />}
        {preview.state !== 'ok' ? (
          <Note
            level={preview.state === 'failed' ? 'danger' : 'warn'}
            text={t(preview.message ?? 'Restarting the camera…')}
            testID="live-camera-note"
            action={
              preview.state === 'failed'
                ? {
                    label: t('Restart camera'),
                    onPress: () => void restartCamera(config),
                    testID: 'live-restart-camera',
                  }
                : undefined
            }
          />
        ) : null}
        {status.status === 'reconnecting' ? (
          <Note
            level="warn"
            text={t(
              'Connection lost. Reconnecting automatically; viewers will see the stream resume.',
            )}
          />
        ) : null}
        {status.status === 'failed' && status.message ? (
          <Note level="danger" text={status.message} />
        ) : null}
        {warnings.map((w) => (
          <Note key={w.id} level={w.level} text={w.text} testID={`live-warning-${w.id}`} />
        ))}
        {error ? (
          <Note
            level="danger"
            text={error}
            testID="live-error"
            action={
              needsSignIn
                ? {
                    label: t('Sign in'),
                    onPress: () => router.push('/facebook'),
                    testID: 'live-signin',
                  }
                : undefined
            }
          />
        ) : null}
        {!target && !active && !hasOpenBroadcast() ? (
          <Note
            level="warn"
            text={t('Choose where to go live first (YouTube, Facebook or a stream key).')}
          />
        ) : null}
      </View>

      {/* Match buttons: only with a score on air; drag the grip to move them. */}
      <MatchColumn
        bounds={{
          left: side.left,
          top: topY + topH,
          right: win.width - side.right,
          bottom: win.height - bottomY - (narrow ? barH + spacing.sm : 0),
        }}
        compact={compact}
        onMore={() => setPanel(panel === 'match' ? null : 'match')}
      />

      {/* Zoom: bottom right (on its side) or standing on the right above the bar (upright). */}
      <View
        style={[
          narrow ? styles.zoomColumn : styles.zoomRow,
          narrow
            ? { right: side.right, bottom: bottomY + barH + spacing.md }
            : { right: side.right, bottom: bottomY + (barH - btn) / 2 },
        ]}
        pointerEvents="box-none"
      >
        <RoundIcon
          icon={narrow ? 'add' : 'remove'}
          label={narrow ? t('Zoom in') : t('Zoom out')}
          size={btn - 6}
          onPress={() => changeZoom(zoom + (narrow ? ZOOM_STEP : -ZOOM_STEP))}
          testID={narrow ? 'live-zoom-in' : 'live-zoom-out'}
        />
        <Pressable
          onPress={() => changeZoom(1)}
          accessibilityRole="button"
          accessibilityLabel={t('Reset zoom')}
          testID="live-zoom"
          style={styles.zoomPill}
        >
          <Text style={styles.zoomText}>{zoom.toFixed(1)}x</Text>
        </Pressable>
        <RoundIcon
          icon={narrow ? 'remove' : 'add'}
          label={narrow ? t('Zoom out') : t('Zoom in')}
          size={btn - 6}
          onPress={() => changeZoom(zoom + (narrow ? -ZOOM_STEP : ZOOM_STEP))}
          testID={narrow ? 'live-zoom-out' : 'live-zoom-in'}
        />
      </View>

      {/* Bottom centre: flash, mic, GO LIVE, camera switch */}
      <View
        style={[styles.bottom, { bottom: bottomY, height: barH, ...side }]}
        pointerEvents="box-none"
      >
        <View style={[styles.controls, { gap }]} pointerEvents="box-none">
          <View
            style={[styles.controlsSide, styles.controlsLeft, { gap }]}
            pointerEvents="box-none"
          >
            <RoundIcon
              icon="flashlight-outline"
              label={torch ? t('Flash off') : t('Flash on')}
              size={btn}
              active={torch}
              onPress={toggleTorch}
              testID="live-torch"
            />
            <MicButton muted={muted} size={btn} onPress={toggleMute} />
          </View>
          <View style={[styles.goRing, compact && styles.goRingCompact]}>
            {active ? (
              <Pressable
                onPress={() => void stop()}
                style={[styles.go, compact && styles.goCompact, styles.stop]}
                accessibilityLabel={t('End stream')}
                testID="live-stop"
              >
                <View style={styles.stopSquare} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void goLive()}
                disabled={!target || starting}
                style={[
                  styles.go,
                  compact && styles.goCompact,
                  (!target || starting) && { opacity: 0.5 },
                ]}
                accessibilityLabel={t('Go live')}
                testID="live-go"
              >
                <Text style={[styles.goText, compact && styles.goTextCompact]}>
                  {starting ? '…' : t('GO\nLIVE')}
                </Text>
              </Pressable>
            )}
          </View>
          <View style={[styles.controlsSide, { gap }]} pointerEvents="box-none">
            <RoundIcon
              icon="camera-reverse-outline"
              label={t('Switch camera')}
              size={btn}
              onPress={() => void engine.switchCamera()}
              testID="live-camera"
            />
          </View>
        </View>
      </View>

      <FacebookLiveSheets
        open={fbSheet}
        onClose={() => setFbSheet(null)}
        onStart={(mode) => void goLive(mode)}
      />
      {panel === 'overlays' ? (
        <SidePanel
          id="Overlays"
          title={t('Overlays')}
          onClose={() => setPanel(null)}
          insets={insets}
        >
          <OverlayToggles />
        </SidePanel>
      ) : null}
      {panel === 'match' ? (
        <SidePanel id="Match" title={t('Match')} onClose={() => setPanel(null)} insets={insets}>
          <MatchPanel />
        </SidePanel>
      ) : null}
    </View>
  );
}

/** Small, dim stat badge (top-left): there when you look, not drawing the eye. */
function Chip({ text, icon, testID }: { text: string; icon?: IconName; testID?: string }) {
  return (
    <View style={styles.chip} testID={testID}>
      {icon ? <Ionicons name={icon} size={11} color="rgba(255,255,255,0.6)" /> : null}
      <Text style={styles.chipText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

/** Mic on/off; while on, green fills it from the bottom as loud as the microphone hears. */
function MicButton({
  muted,
  size,
  onPress,
}: {
  muted: boolean;
  size: number;
  onPress: () => void;
}) {
  const t = useT();
  const level = useEngineStore((s) => s.audioLevel);
  const [fill] = useState(() => new Animated.Value(0));
  const shownLevel = muted ? 0 : level;
  useEffect(() => {
    Animated.timing(fill, {
      toValue: shownLevel,
      duration: 110,
      useNativeDriver: false,
    }).start();
  }, [fill, shownLevel]);
  const height = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={muted ? t('Unmute') : t('Mute')}
      testID="live-mute"
      style={({ pressed }) => pressed && { opacity: 0.75, transform: [{ scale: 0.96 }] }}
    >
      <Glass
        interactive
        tint={muted ? 'rgba(255,31,31,0.75)' : undefined}
        style={[styles.mic, { width: size, height: size, borderRadius: size / 2 }]}
      >
        {muted ? null : (
          <Animated.View
            pointerEvents="none"
            style={[styles.micFill, { height }]}
            testID="live-mic-level"
          />
        )}
        <Ionicons name={muted ? 'mic-off' : 'mic'} size={size * 0.46} color="#fff" />
      </Glass>
    </Pressable>
  );
}

/** "#RRGGBB" with some transparency, so the picture shows through the match buttons. */
function seeThrough(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Clock start/pause, one score button per team and the match menu, bottom-left. Shown only while
 * the stream shows a score (an on-air overlay with a scoreboard or score HTML), so they always go
 * together; drag the small grip to move them anywhere (remembered), long-press it to put back.
 */
function MatchColumn({
  bounds,
  onMore,
  compact,
}: {
  bounds: PanelBounds;
  onMore: () => void;
  compact: boolean;
}) {
  const t = useT();
  const onAir = useOverlayStore((s) => scoreOnAir(s.groups));
  const matchPos = useLiveSettingsStore((s) => s.matchPos);
  const setMatchPos = useLiveSettingsStore((s) => s.setMatchPos);
  const setup = useMatchStore((s) => s.setup);
  const match = useMatchStore();
  // The live score buttons wear the scoreboard's team colours.
  // An on-air overlay's scoreboard wins over one in a hidden overlay.
  const sb = useOverlayStore((s) => {
    const items = [...s.groups.filter((g) => g.visible), ...s.groups].flatMap((g) => g.items);
    return items.find((o) => o.kind === 'scoreboard');
  });
  const sbColors =
    sb?.kind !== 'scoreboard'
      ? DEFAULT_SCOREBOARD_COLORS
      : sb.style === 'otsv'
        ? (() => {
            const o = otsvSettings(sb);
            return {
              homeBg: o.homeColor,
              homeText: '#FFFFFF',
              awayBg: o.awayColor,
              awayText: o.awayTextColor,
            };
          })()
        : sb.colors;
  // ...and its team names (a scoreboard may have its own).
  const shown = sb?.kind === 'scoreboard' ? scoreboardSetup(setup, sb) : setup;
  const homeCode =
    sb?.kind === 'scoreboard' && sb.style === 'otsv'
      ? otsvSettings(sb).homeName || shown.home.code
      : shown.home.code;
  if (!onAir) return null;
  const size = compact ? 48 : 58;
  return (
    <DraggablePanel
      pos={matchPos}
      defaultPos={{ x: 0, y: 1 }}
      onMove={setMatchPos}
      bounds={bounds}
      gap={compact ? spacing.sm : spacing.md}
      testID="live-match-column"
    >
      <Pressable
        onPress={match.toggleClock}
        accessibilityRole="button"
        accessibilityLabel={match.clock.running ? t('Pause clock') : t('Start clock')}
        testID="live-clock-toggle"
        style={({ pressed }) => [
          styles.round,
          { width: size, height: size, borderRadius: size / 2 },
          { backgroundColor: 'rgba(255,31,31,0.82)' },
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Ionicons name={match.clock.running ? 'pause' : 'play'} size={size * 0.42} color="#fff" />
      </Pressable>
      <View style={[styles.scoreRow, compact && { gap: spacing.sm }]}>
        <ScoreButton
          side="home"
          code={homeCode}
          bg={sbColors.homeBg}
          fg={sbColors.homeText}
          score={match.homeScore}
          onChange={match.changeScore}
          size={size}
        />
        <ScoreButton
          side="away"
          code={shown.away.code}
          bg={sbColors.awayBg}
          fg={sbColors.awayText}
          score={match.awayScore}
          onChange={match.changeScore}
          size={size}
        />
        <Pressable
          onPress={onMore}
          accessibilityRole="button"
          accessibilityLabel={t('Match settings')}
          testID="live-match-more"
          style={({ pressed }) => [
            styles.round,
            { width: size, height: size, borderRadius: size / 2 },
            { backgroundColor: 'rgba(255,214,10,0.88)' },
            pressed && { transform: [{ scale: 0.94 }] },
          ]}
        >
          <Ionicons name="megaphone" size={size * 0.4} color="#000" />
        </Pressable>
      </View>
    </DraggablePanel>
  );
}

/** Tap: goal (+1). Long-press: take one back (also in the Match panel). */
function ScoreButton({
  side,
  code,
  bg,
  fg,
  score,
  onChange,
  size,
}: {
  side: Side;
  code: string;
  bg: string;
  fg: string;
  score: number;
  onChange: (side: Side, delta: number) => void;
  size: number;
}) {
  const t = useT();
  return (
    <Pressable
      onPress={() => onChange(side, 1)}
      onLongPress={() => onChange(side, -1)}
      accessibilityRole="button"
      accessibilityLabel={t('{code} plus one', { code })}
      accessibilityHint={t('Long press to take one away')}
      testID={`live-${side}-plus`}
      style={({ pressed }) => [
        styles.scoreBtn,
        { width: size, height: size * 1.12, backgroundColor: seeThrough(bg, 0.72) },
        pressed && { transform: [{ scale: 0.94 }] },
      ]}
    >
      <Text style={[styles.scoreCode, { color: fg }]} numberOfLines={1}>
        {code.slice(0, 1)}
      </Text>
      <Text
        style={[styles.scoreNum, { color: fg, fontSize: size * 0.48 }]}
        testID={`live-score-${side}`}
      >
        {score}
      </Text>
    </Pressable>
  );
}

function OverlayToggles() {
  const t = useT();
  const overlays = useOverlayStore((s) => s.groups);
  const setVisible = useOverlayStore((s) => s.setGroupVisible);
  const hideAll = useOverlayStore((s) => s.hideAll);
  return (
    <>
      {[...overlays].reverse().map((o) => (
        <Pressable
          key={o.id}
          onPress={() => setVisible(o.id, !o.visible)}
          style={[styles.ovRow, o.visible && styles.ovRowOn]}
        >
          <Text style={styles.ovName} numberOfLines={2}>
            {o.name}
          </Text>
          <RedSwitch
            value={o.visible}
            onChange={(v) => setVisible(o.id, v)}
            label={`Show ${o.name}`}
            testID={`live-ov-${o.name}`}
          />
        </Pressable>
      ))}
      <View style={styles.row}>
        <Button label={t('Hide all')} size="sm" onPress={hideAll} testID="live-ov-hide-all" />
        <Button
          label={t('Edit overlays')}
          size="sm"
          variant="ghost"
          onPress={() => router.push('/overlays')}
        />
      </View>
    </>
  );
}

function MatchPanel() {
  const t = useT();
  const match = useMatchStore();
  const setup = match.setup;
  return (
    <>
      <Text style={styles.panelLabel}>{t('Score')}</Text>
      <View style={styles.row}>
        <Button
          label={`${setup.home.code} −1`}
          size="sm"
          onPress={() => match.changeScore('home', -1)}
          testID="live-home-minus"
        />
        <Button
          label={`${setup.away.code} −1`}
          size="sm"
          onPress={() => match.changeScore('away', -1)}
          testID="live-away-minus"
        />
      </View>
      <Text style={styles.panelLabel}>{t('Period')}</Text>
      <Segmented
        options={PERIODS.map((p) => ({ value: p, label: p }))}
        value={match.period}
        onChange={match.setPeriod}
        testIDPrefix="live-period"
        oneRow
      />
      <Button label={t('Next period ▸')} onPress={match.nextPeriod} testID="live-next-period" />
      <Text style={styles.panelLabel}>{t('Clock')}</Text>
      <ClockSetter />
      <View style={styles.row}>
        <Button label={t('−1 min')} size="sm" onPress={() => match.adjustClock(-60_000)} />
        <Button label="−10 s" size="sm" onPress={() => match.adjustClock(-10_000)} />
        <Button label="+10 s" size="sm" onPress={() => match.adjustClock(10_000)} />
        <Button label={t('+1 min')} size="sm" onPress={() => match.adjustClock(60_000)} />
        <Button label={t('Reset')} size="sm" variant="ghost" onPress={match.resetClock} />
      </View>
      <Stepper
        label={t('Half length')}
        value={match.setup.halfLengthMin}
        min={5}
        max={60}
        format={(v) => `${v} min`}
        onChange={(halfLengthMin) => match.updateSetup({ halfLengthMin })}
      />
      <Text style={styles.panelLabel}>{t('Added time (board): +{n}', { n: match.addedMin })}</Text>
      <View style={styles.row}>
        <Button label="−" size="sm" onPress={() => match.setAddedMin(match.addedMin - 1)} />
        <Button
          label="+"
          size="sm"
          onPress={() => match.setAddedMin(match.addedMin + 1)}
          testID="live-added-plus"
        />
      </View>
      <Button
        label={t('Edit teams')}
        size="sm"
        variant="ghost"
        onPress={() => router.push('/teams')}
      />
    </>
  );
}

/** Overlays / Match panel: on the right, inside the safe area (clear of the Dynamic Island). */
/**
 * The clock as the board shows it, and "Set to" for typing an exact time (e.g. 25:00 when the
 * second half kicks off). Setting keeps the clock running or paused as it was.
 */
function ClockSetter() {
  const t = useT();
  const match = useMatchStore();
  const now = useNow(match.clock.running ? 500 : null);
  const shown = formatClock(
    match.period,
    elapsedMs(match.clock, now),
    match.setup.halfLengthMin,
    match.clockSetAtMs,
  );
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const apply = () => {
    const ms = parseMmSs(text);
    if (ms === null) {
      setBad(true);
      return;
    }
    match.setClockTo(ms);
    setText('');
    setBad(false);
  };
  const periodHasClock = match.period === '1H' || match.period === '2H';
  return (
    <View style={styles.clockSet}>
      <Text style={styles.clockNow} testID="live-clock-now">
        {shown.main}
      </Text>
      <View style={styles.clockSetRow}>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setBad(false);
          }}
          onSubmitEditing={apply}
          placeholder={t('mm:ss')}
          placeholderTextColor="rgba(255,255,255,0.4)"
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
          maxLength={6}
          editable={periodHasClock}
          style={[styles.clockInput, bad && styles.clockInputBad]}
          accessibilityLabel={t('Set the clock to (minutes:seconds)')}
          testID="live-clock-input"
        />
        <Button
          label={t('Set clock')}
          size="sm"
          onPress={apply}
          disabled={!periodHasClock || !text.trim()}
          testID="live-clock-set"
        />
      </View>
      {bad ? <Text style={styles.clockHint}>{t('Type minutes:seconds, e.g. 25:00')}</Text> : null}
      {!periodHasClock ? (
        <Text style={styles.clockHint}>{t('Choose 1H or 2H to set the clock.')}</Text>
      ) : null}
    </View>
  );
}

function SidePanel({
  id,
  title,
  insets,
  onClose,
  children,
}: {
  /** Fixed name for tests (the title is translated). */
  id: string;
  title: string;
  insets: { top: number; right: number; bottom: number };
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <Glass
      style={[
        styles.panel,
        {
          right: 0,
          width: 320 + insets.right,
          paddingTop: insets.top + spacing.sm,
          paddingRight: insets.right + spacing.md,
          paddingBottom: insets.bottom,
        },
      ]}
      testID={`live-panel-${id}`}
    >
      <View style={styles.panelHeader}>
        <Text style={styles.panelTitle}>{title}</Text>
        <RoundIcon icon="close" label={t('Close')} onPress={onClose} />
      </View>
      <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
        {children}
      </ScrollView>
    </Glass>
  );
}

function Note({
  level,
  text,
  testID,
  action,
}: {
  level: Warning['level'] | 'info';
  text: string;
  testID?: string;
  action?: { label: string; onPress: () => void; testID?: string };
}) {
  const tone =
    level === 'danger' ? styles.noteDanger : level === 'info' ? styles.noteInfo : styles.noteWarn;
  return (
    <View style={[styles.note, tone, action ? styles.noteRow : null]} testID={testID}>
      <Text style={[styles.noteText, action ? { flexShrink: 1 } : null]}>{text}</Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          style={styles.noteAction}
          testID={action.testID}
          hitSlop={8}
        >
          <Text style={styles.noteActionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  return `${Math.round(bytes / 1e6)} MB`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  topLeft: { position: 'absolute', alignItems: 'flex-start', gap: 4 },
  topCenter: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topCenterSide: { flex: 1, flexDirection: 'row' },
  topCenterLeft: { justifyContent: 'flex-end' },
  topCenterRight: { justifyContent: 'flex-start' },
  timerGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  topRight: { position: 'absolute' },
  topNarrow: { position: 'absolute', gap: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topButtons: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // One row, never wrapping (the four badges stay together).
  chips: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipsNarrow: {},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 11,
    paddingHorizontal: 7,
    height: 22,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  chipText: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  timer: {
    borderRadius: 16,
    paddingHorizontal: 12,
    height: 32,
    justifyContent: 'center',
    flexShrink: 1,
  },
  timerText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  timerTextCompact: { fontSize: 15 },
  messages: { position: 'absolute', alignItems: 'center', gap: spacing.xs },
  note: { borderRadius: 8, paddingHorizontal: spacing.sm, paddingVertical: 6, maxWidth: 460 },
  noteWarn: { backgroundColor: 'rgba(90,67,16,0.95)' },
  noteDanger: { backgroundColor: 'rgba(107,26,26,0.95)' },
  noteInfo: { backgroundColor: 'rgba(28,28,30,0.92)' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  noteAction: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  noteActionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  noteText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  round: { alignItems: 'center', justifyContent: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  scoreBtn: { borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  scoreCode: { fontSize: 13, fontWeight: '900', lineHeight: 15 },
  scoreNum: { fontWeight: '900', fontVariant: ['tabular-nums'] },
  zoomRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  zoomColumn: { position: 'absolute', alignItems: 'center', gap: spacing.sm },
  zoomPill: {
    minWidth: 62,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFD60A',
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomText: { color: '#FFD60A', fontSize: 15, fontWeight: '900' },
  bottom: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, width: '100%' },
  // Equal halves either side of GO LIVE, so it sits exactly in the middle.
  controlsSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  controlsLeft: { justifyContent: 'flex-end' },
  mic: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  micFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(52,199,89,0.85)',
  },
  goRing: { padding: 7, borderRadius: 999, backgroundColor: 'rgba(255,31,31,0.28)' },
  goRingCompact: { padding: 5 },
  go: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goCompact: { width: 60, height: 60, borderRadius: 30 },
  goText: { color: '#fff', fontWeight: '900', fontSize: 17, textAlign: 'center', lineHeight: 19 },
  goTextCompact: { fontSize: 14, lineHeight: 16 },
  stop: { backgroundColor: 'rgba(0,0,0,0.5)' },
  stopSquare: { width: 28, height: 28, borderRadius: 6, backgroundColor: colors.accent },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 320,
    maxWidth: '85%',
    borderRadius: 0,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { color: '#fff', fontSize: 20, fontWeight: '900' },
  clockSet: { gap: 6 },
  clockNow: { color: '#fff', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  clockSetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  clockInput: {
    minWidth: 0,
    flex: 1,
    height: 40,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    fontVariant: ['tabular-nums'],
  },
  clockInputBad: { borderColor: colors.accent },
  clockHint: { color: colors.textMuted, fontSize: 12 },
  panelLabel: { color: colors.textMuted, fontSize: 13, fontWeight: '700', marginTop: spacing.xs },
  ovRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14,
    padding: spacing.sm,
    paddingLeft: spacing.md,
    minHeight: 56,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  ovRowOn: { borderColor: colors.teal },
  ovName: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
