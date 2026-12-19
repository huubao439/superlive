import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '../components/Glass';
import { GlassIcon as RoundIcon, RedSwitch } from '../components/kit';
import { Button, Segmented } from '../components/ui';
import { engine, EnginePreview } from '../engine';
import { BroadcastBanner } from '../features/live/BroadcastBanner';
import { useEnginePreview } from '../features/live/useEnginePreview';
import { useOrientationLock } from '../features/live/useOrientationLock';
import { useNow } from '../hooks/useNow';
import { confirm } from '../lib/confirm';
import { hasOpenBroadcast, startLive, stopLive } from '../live/controller';
import { elapsedMs, formatClock, PERIODS } from '../match/clock';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { describeTarget, useLiveTargetStore } from '../store/liveTargetStore';
import { useMatchStore, type Side } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { bitrateWarning, deviceWarnings, type Warning } from '../stream/reliability';
import { colors, spacing } from '../theme';

const STATUS_LABEL = {
  idle: 'PREVIEW',
  connecting: 'CONNECTING…',
  live: 'LIVE',
  reconnecting: 'RECONNECTING…',
  failed: 'FAILED',
  stopped: 'STOPPED',
} as const;

type Panel = 'overlays' | 'match' | null;

/**
 * Full-screen live view: the preview fills the screen and the controls float over it. Overlay
 * switches, clock and score are one tap away; the round button goes live / ends the stream.
 */
export default function LiveScreen() {
  const config = useEnginePreview();
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  const status = useEngineStore((s) => s.status);
  const stats = useEngineStore((s) => s.stats);
  const device = useEngineStore((s) => s.device);
  const target = useLiveTargetStore((s) => s.target);
  const overlays = useOverlayStore((s) => s.overlays);
  const [panel, setPanel] = useState<Panel>(null);
  const [muted, setMuted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = isStreamActive(status.status);
  const lowered = active ? bitrateWarning(stats, config.bitrateKbps) : null;
  const warnings: Warning[] = [...deviceWarnings(device), ...(lowered ? [lowered] : [])];
  const shown = overlays.filter((o) => o.visible).length;

  const goLive = async () => {
    if (!target) return;
    setError(null);
    setStarting(true);
    try {
      await startLive(target);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  const stop = async () => {
    const detail = hasOpenBroadcast()
      ? 'The broadcast ends for all viewers. The recording stays on your channel / Page.'
      : 'The stream ends for all viewers.';
    if (!(await confirm('End the stream?', detail, 'End stream'))) return;
    await stopLive();
    router.dismissTo('/');
  };

  const toggleMute = () => {
    engine.setMicMuted(!muted);
    setMuted(!muted);
  };

  const t = target ? describeTarget(target) : null;

  return (
    <View style={styles.root}>
      <EnginePreview style={StyleSheet.absoluteFill} />

      {/* Top bar */}
      <View
        style={[
          styles.top,
          {
            top: insets.top + spacing.sm,
            left: insets.left + spacing.sm,
            right: insets.right + spacing.sm,
          },
        ]}
      >
        <View style={styles.topLeft}>
          <RoundIcon
            icon="chevron-back"
            label="Back"
            onPress={() => router.back()}
            testID="live-back"
          />
          <Glass
            style={styles.pill}
            tint={
              status.status === 'live'
                ? 'rgba(255,31,31,0.85)'
                : status.status === 'reconnecting'
                  ? 'rgba(178,106,0,0.85)'
                  : status.status === 'failed'
                    ? 'rgba(139,30,43,0.9)'
                    : undefined
            }
            testID="live-status"
          >
            <Text style={styles.pillText}>
              {status.status === 'live' ? '● ' : ''}
              {STATUS_LABEL[status.status]}
              {active ? `  ${formatDuration(stats?.durationSec ?? 0)}` : ''}
            </Text>
            {active ? (
              <Text style={styles.pillSub} testID="live-stats">
                {status.status === 'reconnecting'
                  ? `no signal · attempt ${status.attempt ?? 1}${status.secondsLeft !== undefined ? ` · ${status.secondsLeft} s left` : ''}`
                  : stats
                    ? `${stats.bitrateKbps} kbps · ${stats.fps} fps`
                    : '-'}
              </Text>
            ) : t ? (
              <Text style={styles.pillSub} numberOfLines={1}>
                {t.title}
              </Text>
            ) : null}
          </Glass>
        </View>
        <View style={styles.topRight}>
          <RoundIcon
            icon={muted ? 'mic-off' : 'mic'}
            label={muted ? 'Unmute' : 'Mute'}
            onPress={toggleMute}
            danger={muted}
            testID="live-mute"
          />
          <RoundIcon
            icon="camera-reverse-outline"
            label="Switch camera"
            onPress={() => void engine.switchCamera()}
          />
          <RoundIcon
            icon="layers"
            label="Overlays"
            badge={String(shown)}
            onPress={() => setPanel(panel === 'overlays' ? null : 'overlays')}
            active={panel === 'overlays'}
            testID="live-overlays"
          />
        </View>
      </View>

      {/* Messages */}
      <View style={[styles.messages, { top: insets.top + 72 }]} pointerEvents="box-none">
        <BroadcastBanner streamActive={active} compact={active} />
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

      {/* Go live / end */}
      <View style={[styles.goWrap, { right: insets.right + spacing.md }]} pointerEvents="box-none">
        {active ? (
          <Pressable
            onPress={() => void stop()}
            style={[styles.go, styles.stop]}
            accessibilityLabel="End stream"
            testID="live-stop"
          >
            <View style={styles.stopSquare} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void goLive()}
            disabled={!target || starting}
            style={[styles.go, (!target || starting) && { opacity: 0.5 }]}
            accessibilityLabel="Go live"
            testID="live-go"
          >
            <Text style={styles.goText}>{starting ? '…' : 'GO\nLIVE'}</Text>
          </Pressable>
        )}
      </View>

      {/* Bottom: score + clock */}
      <MatchBar
        bottom={insets.bottom + spacing.sm}
        left={insets.left + spacing.sm}
        right={insets.right + 110}
        onMore={() => setPanel(panel === 'match' ? null : 'match')}
      />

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

function MatchBar({
  bottom,
  left,
  right,
  onMore,
}: {
  bottom: number;
  left: number;
  right: number;
  onMore: () => void;
}) {
  const setup = useMatchStore((s) => s.setup);
  const match = useMatchStore();
  const now = useNow(match.clock.running ? 250 : null);
  const clock = formatClock(match.period, elapsedMs(match.clock, now), setup.halfLengthMin);
  return (
    <View style={[styles.bar, { bottom, left, right }]} pointerEvents="box-none">
      <TeamControl
        side="home"
        code={setup.home.code}
        color={setup.home.color}
        score={match.homeScore}
        onChange={match.changeScore}
      />
      <Glass style={styles.clockBox}>
        <Pressable
          onPress={onMore}
          style={styles.period}
          accessibilityLabel="Match settings"
          testID="live-match-more"
        >
          <Text style={styles.periodText}>{match.period} ⋯</Text>
        </Pressable>
        <Text style={styles.clock} testID="live-clock">
          {clock.main}
          {clock.extra ? <Text style={styles.extra}> {clock.extra}</Text> : null}
        </Text>
        <Pressable
          onPress={match.toggleClock}
          style={[
            styles.clockBtn,
            { backgroundColor: match.clock.running ? colors.surfaceHigh : colors.ok },
          ]}
          accessibilityLabel={match.clock.running ? 'Pause clock' : 'Start clock'}
          testID="live-clock-toggle"
        >
          <Ionicons name={match.clock.running ? 'pause' : 'play'} size={22} color="#fff" />
        </Pressable>
      </Glass>
      <TeamControl
        side="away"
        code={setup.away.code}
        color={setup.away.color}
        score={match.awayScore}
        onChange={match.changeScore}
      />
    </View>
  );
}

function TeamControl({
  side,
  code,
  color,
  score,
  onChange,
}: {
  side: Side;
  code: string;
  color: string;
  score: number;
  onChange: (side: Side, delta: number) => void;
}) {
  const minus = (
    <Pressable
      onPress={() => onChange(side, -1)}
      style={styles.minus}
      accessibilityLabel={`${code} minus one`}
      testID={`live-${side}-minus`}
    >
      <Text style={styles.minusText}>−</Text>
    </Pressable>
  );
  const plus = (
    <Pressable
      onPress={() => onChange(side, 1)}
      style={styles.plus}
      accessibilityLabel={`${code} plus one`}
      testID={`live-${side}-plus`}
    >
      <Text style={styles.plusText}>+1</Text>
    </Pressable>
  );
  return (
    <Glass style={styles.team}>
      {side === 'home' ? minus : plus}
      <View style={styles.teamScore}>
        <View style={[styles.teamBar, { backgroundColor: color }]} />
        <Text style={styles.teamCode} numberOfLines={1}>
          {code}
        </Text>
        <Text style={styles.score} testID={`live-score-${side}`}>
          {score}
        </Text>
      </View>
      {side === 'home' ? plus : minus}
    </Glass>
  );
}

function OverlayToggles() {
  const overlays = useOverlayStore((s) => s.overlays);
  const setVisible = useOverlayStore((s) => s.setVisible);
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
  return (
    <>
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

function Note({ level, text, testID }: { level: Warning['level']; text: string; testID?: string }) {
  return (
    <View
      style={[styles.note, level === 'danger' ? styles.noteDanger : styles.noteWarn]}
      testID={testID}
    >
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  topRight: { flexDirection: 'row', gap: spacing.sm },
  pill: {
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    flexShrink: 1,
    maxWidth: 360,
  },
  pillText: { color: '#fff', fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pillSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontVariant: ['tabular-nums'] },
  messages: {
    position: 'absolute',
    left: spacing.md,
    right: 120,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  note: { borderRadius: 8, paddingHorizontal: spacing.sm, paddingVertical: 6, maxWidth: 460 },
  noteWarn: { backgroundColor: 'rgba(90,67,16,0.95)' },
  noteDanger: { backgroundColor: 'rgba(107,26,26,0.95)' },
  noteText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  goWrap: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  go: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.accent,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goText: { color: '#fff', fontWeight: '900', fontSize: 16, textAlign: 'center', lineHeight: 18 },
  stop: { backgroundColor: 'rgba(0,0,0,0.5)' },
  stopSquare: { width: 30, height: 30, borderRadius: 6, backgroundColor: colors.accent },
  bar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  team: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 20,
    padding: 8,
  },
  teamScore: { alignItems: 'center', minWidth: 54 },
  teamBar: { height: 4, alignSelf: 'stretch', borderRadius: 2, marginBottom: 2 },
  teamCode: { color: '#fff', fontSize: 12, fontWeight: '800' },
  score: {
    color: '#fff',
    fontSize: 30,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    lineHeight: 34,
  },
  plus: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: { color: '#fff', fontSize: 20, fontWeight: '900' },
  minus: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  minusText: { color: '#fff', fontSize: 22, fontWeight: '900' },
  clockBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 20,
    padding: 8,
  },
  period: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  periodText: { color: colors.warn, fontWeight: '900', fontSize: 14 },
  clock: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    minWidth: 84,
    textAlign: 'center',
  },
  extra: { color: colors.warn, fontSize: 18 },
  clockBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
