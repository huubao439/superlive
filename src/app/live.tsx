import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '../components/Glass';
import { GlassIcon as RoundIcon, RedSwitch, type IconName } from '../components/kit';
import { Button, Segmented } from '../components/ui';
import { engine, EnginePreview } from '../engine';
import { BroadcastBanner } from '../features/live/BroadcastBanner';
import { DraggablePanel, type PanelBounds } from '../features/live/DraggablePanel';
import { restartCamera } from '../features/live/previewHealth';
import { useEnginePreview } from '../features/live/useEnginePreview';
import { useOrientationLock } from '../features/live/useOrientationLock';
import { useNow } from '../hooks/useNow';
import { confirm } from '../lib/confirm';
import { hasOpenBroadcast, startLive, stopLive } from '../live/controller';
import { elapsedMs, formatClock, PERIODS } from '../match/clock';
import {
  liveTargetKey,
  shouldStartNewMatch,
  snapshotOf,
  type MatchSnapshot,
} from '../match/newMatch';
import { DEFAULT_SCOREBOARD_COLORS } from '../overlay/defaults';
import { scoreOnAir } from '../overlay/layers';
import { otsvSettings } from '../overlay/otsv';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useLiveTargetStore, type LiveTarget } from '../store/liveTargetStore';
import { useMatchStore, type Side } from '../store/matchStore';
import { useOverlayImageStore } from '../store/overlayImageStore';
import { useOverlayStore } from '../store/overlayStore';
import { QUALITY_PRESETS } from '../stream/quality';
import { bitrateWarning, deviceWarnings, type Warning } from '../stream/reliability';
import { colors, spacing } from '../theme';

const STATUS_LABEL = {
  idle: 'PREVIEW',
  connecting: 'CONNECTING…',
  live: '● LIVE',
  reconnecting: 'RECONNECTING…',
  failed: 'FAILED',
  stopped: 'STOPPED',
} as const;

type Panel = 'overlays' | 'match' | null;

const ZOOM_STEP = 0.5;
const MAX_ZOOM = 8;

function watchLink(t: LiveTarget | null): string | null {
  return t?.kind === 'youtube' ? `https://youtu.be/${t.broadcastId}` : null;
}

/**
 * Full-screen live view: the camera fills the screen and glass controls float over it. Top: camera
 * switch, share, the stream timer and its stats. Left: match clock, match menu and one big score
 * button per team. Right: zoom. Bottom: one chip per overlay (red = on air) and the GO LIVE button.
 */
export default function LiveScreen() {
  const config = useEnginePreview();
  const orientation = useLiveSettingsStore((s) => s.orientation);
  const quality = useLiveSettingsStore((s) => s.quality);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  // A phone on its side is short: smaller buttons so the side columns fit between top and bottom.
  const win = useWindowDimensions();
  const compact = win.height < 520;
  // Narrow (a phone held upright): the timer and stats move to a second row under the buttons.
  const narrow = win.width < 520;
  const btn = compact || win.width < 360 ? 42 : 50;
  const topRows = narrow ? 104 : 60;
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
  /** The score / clock before GO LIVE started a new match, while Undo is offered. */
  const [undo, setUndo] = useState<MatchSnapshot | null>(null);
  const preview = useEngineStore((s) => s.preview);
  const active = isStreamActive(status.status);
  const targetKey = target ? liveTargetKey(target) : null;

  // Undo is offered for 15 s.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 15_000);
    return () => clearTimeout(timer);
  }, [undo]);

  // While live, remember that this target is in use (a restart within 20 min keeps the score).
  useEffect(() => {
    if (!active || !targetKey) return;
    const mark = () => useMatchStore.getState().markLive(targetKey, Date.now());
    mark();
    const timer = setInterval(mark, 30_000);
    return () => {
      clearInterval(timer);
      mark();
    };
  }, [active, targetKey]);
  const lowered = active ? bitrateWarning(stats, config.bitrateKbps) : null;
  const warnings: Warning[] = [...deviceWarnings(device), ...(lowered ? [lowered] : [])];
  const shown = overlays.filter((o) => o.visible).length;
  const link = watchLink(target);

  const goLive = async () => {
    if (!target) return;
    setError(null);
    setStarting(true);
    // A new live starts a new match: score 0-0 and the clock reset (Undo puts them back).
    const key = liveTargetKey(target);
    const match = useMatchStore.getState();
    const before = snapshotOf(match);
    const reset = shouldStartNewMatch(before, match.lastLive, key, Date.now());
    if (reset) match.newMatch();
    try {
      await startLive(target);
      useMatchStore.getState().markLive(key, Date.now());
      setUndo(reset ? before : null);
    } catch (e) {
      if (reset) useMatchStore.getState().restore(before);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };
  const undoNewMatch = () => {
    if (undo) useMatchStore.getState().restore(undo);
    setUndo(null);
  };

  const stop = async () => {
    const detail = hasOpenBroadcast()
      ? 'The broadcast ends for all viewers. The recording stays on your channel / Page.'
      : 'The stream ends for all viewers.';
    if (!(await confirm('End the stream?', detail, 'End stream'))) return;
    await stopLive();
    router.dismissTo('/');
  };

  const close = async () => {
    if (active) {
      await stop();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const toggleMute = () => {
    engine.setMicMuted(!muted);
    setMuted(!muted);
  };
  const toggleTorch = () => {
    engine.setTorch(!torch);
    setTorch(!torch);
  };
  const changeZoom = (next: number) => {
    const z = Math.round(Math.min(MAX_ZOOM, Math.max(1, next)) * 10) / 10;
    engine.setZoom(z);
    setZoom(z);
  };

  const statusTint =
    status.status === 'live'
      ? 'rgba(255,31,31,0.85)'
      : status.status === 'reconnecting'
        ? 'rgba(178,106,0,0.85)'
        : status.status === 'failed'
          ? 'rgba(139,30,43,0.9)'
          : undefined;
  const battery = device?.batteryLevel != null ? `${Math.round(device.batteryLevel * 100)}%` : null;
  const kbpsText =
    status.status === 'reconnecting'
      ? `no signal · attempt ${status.attempt ?? 1}${status.secondsLeft !== undefined ? ` · ${status.secondsLeft} s left` : ''}`
      : `${active && stats ? stats.bitrateKbps : 0} Kbps`;

  return (
    <View style={styles.root}>
      <EnginePreview style={StyleSheet.absoluteFill} />

      {/* Top row: camera + share | timer + stats | scoreboard, layers, close */}
      <View
        style={[
          styles.top,
          narrow && styles.topNarrow,
          {
            top: insets.top + spacing.sm,
            left: insets.left + spacing.md,
            right: insets.right + spacing.md,
          },
        ]}
        pointerEvents="box-none"
      >
        {narrow ? (
          <>
            <View style={styles.topRow} pointerEvents="box-none">
              <View style={styles.topSide}>
                <Pressable
                  onPress={() => void engine.switchCamera()}
                  accessibilityRole="button"
                  accessibilityLabel="Switch camera"
                  testID="live-camera"
                >
                  <Glass interactive style={styles.camPill}>
                    <Ionicons name="camera-reverse-outline" size={20} color="#fff" />
                    <Text style={styles.camText}>CAM</Text>
                  </Glass>
                </Pressable>
                {link ? (
                  <RoundIcon
                    icon="share-outline"
                    label="Share watch link"
                    size={44}
                    onPress={() => void Share.share({ message: link, url: link })}
                    testID="live-share"
                  />
                ) : null}
              </View>

              <View style={[styles.topSide, { justifyContent: 'flex-end' }]}>
                <RoundIcon
                  icon="football-outline"
                  label="Match"
                  size={44}
                  onPress={() => setPanel(panel === 'match' ? null : 'match')}
                  active={panel === 'match'}
                />
                <RoundIcon
                  icon="layers"
                  label="Overlays"
                  size={44}
                  badge={String(shown)}
                  onPress={() => setPanel(panel === 'overlays' ? null : 'overlays')}
                  active={panel === 'overlays'}
                  testID="live-overlays"
                />
                <RoundIcon
                  icon="close"
                  label={active ? 'End stream' : 'Close'}
                  size={44}
                  onPress={() => void close()}
                  testID="live-back"
                />
              </View>
            </View>
            <View style={styles.topCenter} pointerEvents="box-none">
              <Glass style={styles.timer} tint={statusTint} testID="live-status">
                <Text style={styles.timerText}>
                  {status.status === 'idle' ? '' : `${STATUS_LABEL[status.status]}  `}
                  {formatDuration(active ? (stats?.durationSec ?? 0) : 0)}
                </Text>
              </Glass>
              <View style={styles.chips}>
                {active ? <Chip text={formatBytes(sentBytes)} testID="live-data" /> : null}
                {battery ? (
                  <Chip icon={device?.charging ? 'flash' : 'battery-half'} text={battery} />
                ) : null}
                <Chip
                  text={`${QUALITY_PRESETS[quality].badge} ${config.fps} FPS`}
                  testID="live-quality"
                />
                <Chip text={kbpsText} testID="live-stats" />
              </View>
            </View>
          </>
        ) : (
          <>
            <View style={styles.topSide}>
              <Pressable
                onPress={() => void engine.switchCamera()}
                accessibilityRole="button"
                accessibilityLabel="Switch camera"
                testID="live-camera"
              >
                <Glass interactive style={styles.camPill}>
                  <Ionicons name="camera-reverse-outline" size={20} color="#fff" />
                  <Text style={styles.camText}>CAM</Text>
                </Glass>
              </Pressable>
              {link ? (
                <RoundIcon
                  icon="share-outline"
                  label="Share watch link"
                  size={44}
                  onPress={() => void Share.share({ message: link, url: link })}
                  testID="live-share"
                />
              ) : null}
            </View>

            <View style={styles.topCenter} pointerEvents="box-none">
              <Glass style={styles.timer} tint={statusTint} testID="live-status">
                <Text style={styles.timerText}>
                  {status.status === 'idle' ? '' : `${STATUS_LABEL[status.status]}  `}
                  {formatDuration(active ? (stats?.durationSec ?? 0) : 0)}
                </Text>
              </Glass>
              <View style={styles.chips}>
                {active ? <Chip text={formatBytes(sentBytes)} testID="live-data" /> : null}
                {battery ? (
                  <Chip icon={device?.charging ? 'flash' : 'battery-half'} text={battery} />
                ) : null}
                <Chip
                  text={`${QUALITY_PRESETS[quality].badge} ${config.fps} FPS`}
                  testID="live-quality"
                />
                <Chip text={kbpsText} testID="live-stats" />
              </View>
            </View>

            <View style={[styles.topSide, { justifyContent: 'flex-end' }]}>
              <RoundIcon
                icon="football-outline"
                label="Match"
                size={44}
                onPress={() => setPanel(panel === 'match' ? null : 'match')}
                active={panel === 'match'}
              />
              <RoundIcon
                icon="layers"
                label="Overlays"
                size={44}
                badge={String(shown)}
                onPress={() => setPanel(panel === 'overlays' ? null : 'overlays')}
                active={panel === 'overlays'}
                testID="live-overlays"
              />
              <RoundIcon
                icon="close"
                label={active ? 'End stream' : 'Close'}
                size={44}
                onPress={() => void close()}
                testID="live-back"
              />
            </View>
          </>
        )}
      </View>

      {/* Messages */}
      <View
        style={[
          styles.messages,
          {
            top: insets.top + topRows + 50,
            left: insets.left + (narrow ? spacing.md : 96),
            right: insets.right + (narrow ? spacing.md : 96),
          },
        ]}
        pointerEvents="box-none"
      >
        <BroadcastBanner streamActive={active} compact={active} />
        {preview.state !== 'ok' ? (
          <Note
            level={preview.state === 'failed' ? 'danger' : 'warn'}
            text={preview.message ?? 'Restarting the camera…'}
            testID="live-camera-note"
            action={
              preview.state === 'failed'
                ? {
                    label: 'Restart camera',
                    onPress: () => void restartCamera(config),
                    testID: 'live-restart-camera',
                  }
                : undefined
            }
          />
        ) : null}
        {undo ? (
          <Note
            level="info"
            text={`New match: score 0 - 0 and clock reset (was ${undo.homeScore} - ${undo.awayScore}).`}
            testID="live-new-match"
            action={{ label: 'Undo', onPress: undoNewMatch, testID: 'live-new-match-undo' }}
          />
        ) : null}
        {status.status === 'reconnecting' ? (
          <Note
            level="warn"
            text="Connection lost. Reconnecting automatically; viewers will see the stream resume."
          />
        ) : null}
        {status.status === 'failed' && status.message ? (
          <Note level="danger" text={status.message} />
        ) : null}
        {warnings.map((w) => (
          <Note key={w.id} level={w.level} text={w.text} testID={`live-warning-${w.id}`} />
        ))}
        {error ? <Note level="danger" text={error} testID="live-error" /> : null}
        {!target && !active && !hasOpenBroadcast() ? (
          <Note
            level="warn"
            text="Choose where to go live first (YouTube, Facebook or a stream key)."
          />
        ) : null}
      </View>

      {/* Clock, match menu, scores: only with a score on air; drag the grip to move them. */}
      <MatchColumn
        bounds={{
          left: insets.left + spacing.md,
          top: insets.top + topRows,
          right: win.width - insets.right - spacing.md,
          bottom: win.height - insets.bottom - spacing.sm,
        }}
        compact={compact}
        tiny={win.height < 360}
        onMore={() => setPanel(panel === 'match' ? null : 'match')}
      />

      {/* Right: zoom */}
      <View
        style={[
          styles.side,
          {
            right: insets.right + spacing.md,
            top: insets.top + topRows,
            bottom: insets.bottom + (narrow ? 150 : spacing.sm),
            alignItems: 'flex-end',
          },
        ]}
        pointerEvents="box-none"
      >
        <RoundIcon
          icon="add"
          label="Zoom in"
          size={compact ? 40 : 46}
          onPress={() => changeZoom(zoom + ZOOM_STEP)}
          testID="live-zoom-in"
        />
        <Pressable
          onPress={() => changeZoom(1)}
          accessibilityRole="button"
          accessibilityLabel="Reset zoom"
          testID="live-zoom"
          style={styles.zoomDot}
        >
          <Text style={styles.zoomText}>{zoom.toFixed(1)}x</Text>
        </Pressable>
        <RoundIcon
          icon="remove"
          label="Zoom out"
          size={compact ? 40 : 46}
          onPress={() => changeZoom(zoom - ZOOM_STEP)}
          testID="live-zoom-out"
        />
      </View>

      {/* Bottom: overlay chips + controls */}
      <View
        style={[
          styles.bottom,
          {
            bottom: insets.bottom + spacing.sm,
            left: insets.left + (narrow ? spacing.sm : 96),
            right: insets.right + (narrow ? spacing.sm : 76),
            gap: compact ? 6 : spacing.sm,
          },
        ]}
        pointerEvents="box-none"
      >
        <OverlayChips />
        <View style={[styles.controls, win.width < 400 && { gap: spacing.sm }]}>
          <RoundIcon
            icon="flashlight-outline"
            label={torch ? 'Flash off' : 'Flash on'}
            size={btn}
            active={torch}
            onPress={toggleTorch}
            testID="live-torch"
          />
          <RoundIcon
            icon={muted ? 'mic-off' : 'mic'}
            label={muted ? 'Unmute' : 'Mute'}
            size={btn}
            onPress={toggleMute}
            danger={muted}
            testID="live-mute"
          />
          {active ? (
            <Pressable
              onPress={() => void stop()}
              style={[styles.go, compact && styles.goCompact, styles.stop]}
              accessibilityLabel="End stream"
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
              accessibilityLabel="Go live"
              testID="live-go"
            >
              <Text style={styles.goText}>{starting ? '…' : 'GO\nLIVE'}</Text>
            </Pressable>
          )}
          <RoundIcon
            icon="camera-reverse-outline"
            label="Switch camera"
            size={btn}
            onPress={() => void engine.switchCamera()}
          />
          <RoundIcon
            icon="create-outline"
            label="Edit overlays"
            size={btn}
            onPress={() => router.push('/overlays')}
            testID="live-edit-overlays"
          />
        </View>
      </View>

      {panel === 'overlays' ? (
        <SidePanel
          title="Overlays"
          onClose={() => setPanel(null)}
          insetsTop={insets.top}
          side="right"
        >
          <OverlayToggles />
        </SidePanel>
      ) : null}
      {panel === 'match' ? (
        <SidePanel title="Match" onClose={() => setPanel(null)} insetsTop={insets.top} side="left">
          <MatchPanel />
        </SidePanel>
      ) : null}
    </View>
  );
}

function Chip({ text, icon, testID }: { text: string; icon?: IconName; testID?: string }) {
  return (
    <Glass style={styles.chip} testID={testID}>
      {icon ? <Ionicons name={icon} size={13} color="#FFD60A" /> : null}
      <Text style={styles.chipText} numberOfLines={1}>
        {text}
      </Text>
    </Glass>
  );
}

/**
 * One small button per overlay: tap to put the whole overlay (all its items) on air (red) or take
 * it off. ⚠ marks an overlay with an item that failed to capture; long-press shows why.
 */
function OverlayChips() {
  const overlays = useOverlayStore((s) => s.groups);
  const toggle = useOverlayStore((s) => s.toggleGroup);
  const errors = useOverlayImageStore((s) => s.errors);
  if (overlays.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.ovChips}
      style={styles.ovChipsScroll}
    >
      {[...overlays].reverse().map((o) => {
        const problems = o.items.flatMap((it) => {
          const err = errors[it.id];
          return err ? [`${it.name}: ${err}`] : [];
        });
        const problem = problems.length ? problems.join('\n') : undefined;
        return (
          <Pressable
            key={o.id}
            onPress={() => toggle(o.id)}
            onLongPress={() => {
              if (problem) Alert.alert(o.name, problem);
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: o.visible }}
            accessibilityLabel={`${o.visible ? 'Hide' : 'Show'} ${o.name}`}
            accessibilityHint={problem}
            testID={`live-chip-${o.name}`}
            style={({ pressed }) => [
              styles.ovChip,
              o.visible && styles.ovChipOn,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={[styles.ovChipText, o.visible && { color: '#fff' }]} numberOfLines={1}>
              {problem ? '⚠ ' : ''}
              {o.name.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Clock, match menu and one score button per team. Shown only while the stream shows a score
 * (an on-air overlay with a scoreboard or score HTML), so they always go together; the column can
 * be dragged anywhere by its grip and remembers where.
 */
function MatchColumn({
  bounds,
  onMore,
  compact,
  tiny = false,
}: {
  bounds: PanelBounds;
  onMore: () => void;
  compact: boolean;
  /** Very short screens: the two score buttons side by side. */
  tiny?: boolean;
}) {
  const onAir = useOverlayStore((s) => scoreOnAir(s.groups));
  const matchPos = useLiveSettingsStore((s) => s.matchPos);
  const setMatchPos = useLiveSettingsStore((s) => s.setMatchPos);
  const small = compact ? styles.roundCompact : null;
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
  const now = useNow(match.clock.running ? 250 : null);
  const clock = formatClock(match.period, elapsedMs(match.clock, now), setup.halfLengthMin);
  if (!onAir) return null;
  return (
    <DraggablePanel
      pos={matchPos}
      onMove={setMatchPos}
      bounds={bounds}
      gap={compact ? spacing.sm : spacing.md}
      testID="live-match-column"
    >
      <Pressable
        onPress={match.toggleClock}
        accessibilityRole="button"
        accessibilityLabel={match.clock.running ? 'Pause clock' : 'Start clock'}
        testID="live-clock-toggle"
        style={styles.clockRow}
      >
        <View style={[styles.round, small, { backgroundColor: colors.accent }]}>
          <Ionicons name={match.clock.running ? 'pause' : 'play'} size={24} color="#fff" />
        </View>
        <Glass style={styles.clockPill}>
          <Text style={styles.clockText} testID="live-clock">
            {clock.main}
            {clock.extra ? <Text style={styles.extra}> {clock.extra}</Text> : null}
          </Text>
          <Text style={styles.periodText}>{match.period}</Text>
        </Glass>
      </Pressable>
      <Pressable
        onPress={onMore}
        accessibilityRole="button"
        accessibilityLabel="Match settings"
        testID="live-match-more"
        style={[styles.round, small, { backgroundColor: '#FFD60A' }]}
      >
        <Ionicons name="megaphone" size={22} color="#000" />
      </Pressable>
      <View style={tiny ? styles.scoreRow : { gap: compact ? spacing.sm : spacing.md }}>
        <ScoreButton
          side="home"
          code={setup.home.code}
          bg={sbColors.homeBg}
          fg={sbColors.homeText}
          score={match.homeScore}
          onChange={match.changeScore}
          compact={compact}
        />
        <ScoreButton
          side="away"
          code={setup.away.code}
          bg={sbColors.awayBg}
          fg={sbColors.awayText}
          score={match.awayScore}
          onChange={match.changeScore}
          compact={compact}
        />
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
  compact,
}: {
  side: Side;
  code: string;
  bg: string;
  fg: string;
  score: number;
  onChange: (side: Side, delta: number) => void;
  compact: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(side, 1)}
      onLongPress={() => onChange(side, -1)}
      accessibilityRole="button"
      accessibilityLabel={`${code} plus one`}
      accessibilityHint="Long press to take one away"
      testID={`live-${side}-plus`}
      style={({ pressed }) => [
        styles.scoreBtn,
        compact && styles.roundCompact,
        { backgroundColor: bg },
        pressed && { transform: [{ scale: 0.94 }] },
      ]}
    >
      <Text style={[styles.scoreCode, { color: fg }]} numberOfLines={1}>
        {code.slice(0, 1)}
      </Text>
      <Text style={[styles.scoreNum, { color: fg }]} testID={`live-score-${side}`}>
        {score}
      </Text>
    </Pressable>
  );
}

function OverlayToggles() {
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
        <Button label="Hide all" size="sm" onPress={hideAll} testID="live-ov-hide-all" />
        <Button
          label="Edit overlays"
          size="sm"
          variant="ghost"
          onPress={() => router.push('/overlays')}
        />
      </View>
    </>
  );
}

function MatchPanel() {
  const match = useMatchStore();
  const setup = match.setup;
  return (
    <>
      <Text style={styles.panelLabel}>Score</Text>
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
      <Text style={styles.panelLabel}>Period</Text>
      <Segmented
        options={PERIODS.map((p) => ({ value: p, label: p }))}
        value={match.period}
        onChange={match.setPeriod}
        testIDPrefix="live-period"
      />
      <Button label="Next period ▸" onPress={match.nextPeriod} testID="live-next-period" />
      <Text style={styles.panelLabel}>Clock</Text>
      <View style={styles.row}>
        <Button label="−1 min" size="sm" onPress={() => match.adjustClock(-60_000)} />
        <Button label="+1 min" size="sm" onPress={() => match.adjustClock(60_000)} />
        <Button label="Reset" size="sm" variant="ghost" onPress={match.resetClock} />
      </View>
      <Text style={styles.panelLabel}>Added time (board): +{match.addedMin}</Text>
      <View style={styles.row}>
        <Button label="−" size="sm" onPress={() => match.setAddedMin(match.addedMin - 1)} />
        <Button
          label="+"
          size="sm"
          onPress={() => match.setAddedMin(match.addedMin + 1)}
          testID="live-added-plus"
        />
      </View>
      <Button label="Edit teams" size="sm" variant="ghost" onPress={() => router.push('/teams')} />
    </>
  );
}

function SidePanel({
  title,
  side,
  insetsTop,
  onClose,
  children,
}: {
  title: string;
  side: 'left' | 'right';
  insetsTop: number;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Glass
      style={[
        styles.panel,
        side === 'right' ? { right: 0 } : { left: 0 },
        { paddingTop: insetsTop + spacing.sm },
      ]}
      testID={`live-panel-${title}`}
    >
      <View style={styles.panelHeader}>
        <Text style={styles.panelTitle}>{title}</Text>
        <RoundIcon icon="close" label="Close" onPress={onClose} />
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
  top: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  topSide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  scoreRow: { flexDirection: 'row', gap: spacing.sm },
  topNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topCenter: { alignItems: 'center', gap: 6, flexShrink: 1 },
  camPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
  },
  camText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  timer: { borderRadius: 18, paddingHorizontal: 16, paddingVertical: 7 },
  timerText: { color: '#fff', fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { color: '#fff', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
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
  side: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  round: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundCompact: { width: 44, height: 44, borderRadius: 22 },
  clockRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  clockPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  clockText: { color: '#fff', fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  extra: { color: colors.warn, fontSize: 15 },
  periodText: { color: colors.warn, fontSize: 13, fontWeight: '900' },
  scoreBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  scoreCode: { fontSize: 12, fontWeight: '900', lineHeight: 14 },
  scoreNum: { fontSize: 22, fontWeight: '900', lineHeight: 24, fontVariant: ['tabular-nums'] },
  zoomDot: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomText: { color: '#000', fontSize: 13, fontWeight: '800' },
  bottom: { position: 'absolute', gap: spacing.sm, alignItems: 'center' },
  // Scrolls inside the space between the side columns; centred while it fits.
  ovChipsScroll: { flexGrow: 0, alignSelf: 'stretch' },
  ovChips: { gap: 6, paddingHorizontal: 2, flexGrow: 1, justifyContent: 'center' },
  ovChip: {
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 8,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    maxWidth: 180,
  },
  ovChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  ovChipText: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '800' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  go: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.accent,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goCompact: { width: 62, height: 62, borderRadius: 31, borderWidth: 3 },
  goText: { color: '#fff', fontWeight: '900', fontSize: 15, textAlign: 'center', lineHeight: 17 },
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
