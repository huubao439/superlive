import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button, Card, SectionTitle, Segmented } from '../components/ui';
import { engine } from '../engine';
import { PreviewBox } from '../features/live/PreviewBox';
import { useEnginePreview } from '../features/live/useEnginePreview';
import { useOrientationLock } from '../features/live/useOrientationLock';
import { YouTubeLiveCard } from '../features/youtube/YouTubeLiveCard';
import { useNow } from '../hooks/useNow';
import { confirm } from '../lib/confirm';
import { elapsedMs, formatClock, PERIODS } from '../match/clock';
import { LAYER_IDS, LAYER_LABELS } from '../overlay/types';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useMatchStore, type Side } from '../store/matchStore';
import { useActivePreset, usePresetStore } from '../store/presetStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { bitrateWarning, deviceWarnings, type Warning } from '../stream/reliability';
import { colors, spacing } from '../theme';
import { endYouTubeBroadcast } from '../youtube/controller';

const STATUS_LABEL = {
  idle: 'NOT LIVE',
  connecting: 'CONNECTING…',
  live: 'LIVE',
  reconnecting: 'RECONNECTING…',
  failed: 'FAILED',
  stopped: 'STOPPED',
} as const;

export default function LiveControlScreen() {
  const config = useEnginePreview();
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const status = useEngineStore((s) => s.status);
  const stats = useEngineStore((s) => s.stats);
  const device = useEngineStore((s) => s.device);
  const preset = useActivePreset();
  const setLayout = usePresetStore((s) => s.setLayout);
  const match = useMatchStore();
  const [muted, setMuted] = useState(false);
  const { width, height } = useWindowDimensions();
  const side = width >= 900 || (width > height && width >= 700);
  const active = isStreamActive(status.status);
  const lowered = active ? bitrateWarning(stats, config.bitrateKbps) : null;
  const warnings: Warning[] = [...deviceWarnings(device), ...(lowered ? [lowered] : [])];

  const now = useNow(match.clock.running ? 250 : null);
  const clock = formatClock(
    match.period,
    elapsedMs(match.clock, now),
    preset.scoreboard.halfLengthMin,
  );

  const toggleMute = () => {
    engine.setMicMuted(!muted);
    setMuted(!muted);
  };

  const youtubeBroadcast = useYouTubeStore((s) => s.current);

  const onStop = async () => {
    const yt = useYouTubeStore.getState().current;
    const detail = yt
      ? 'The YouTube broadcast ends for all viewers. The recording stays on your channel.'
      : 'The broadcast ends for all viewers.';
    if (!(await confirm('Stop stream?', detail, 'Stop stream'))) return;
    await engine.stopStream();
    if (yt) await endYouTubeBroadcast();
    router.dismissTo('/');
  };

  // Score and clock are what the operator touches most, so on a phone they come right after the
  // preview; mic/camera and overlay toggles follow. Wide screens use two columns.
  const primary = (
    <>
      <Card>
        <View style={styles.scoreRow}>
          <TeamScore
            side="home"
            name={preset.scoreboard.home.name}
            color={preset.scoreboard.home.color}
            score={match.homeScore}
            onChange={match.changeScore}
          />
          <TeamScore
            side="away"
            name={preset.scoreboard.away.name}
            color={preset.scoreboard.away.color}
            score={match.awayScore}
            onChange={match.changeScore}
          />
        </View>
      </Card>

      <Card>
        <View style={styles.clockRow}>
          <Text style={styles.clock} testID="live-clock">
            {clock.main}
          </Text>
          {clock.extra ? <Text style={styles.extra}>{clock.extra}</Text> : null}
        </View>
        <Button
          label={match.clock.running ? 'Pause clock' : 'Start clock'}
          variant={match.clock.running ? 'secondary' : 'ok'}
          size="xl"
          onPress={match.toggleClock}
          testID="live-clock-toggle"
        />
        <View style={styles.row}>
          <Button label="−1 min" onPress={() => match.adjustClock(-60_000)} style={{ flex: 1 }} />
          <Button label="+1 min" onPress={() => match.adjustClock(60_000)} style={{ flex: 1 }} />
          <Button label="Reset" variant="ghost" onPress={match.resetClock} style={{ flex: 1 }} />
        </View>
        <SectionTitle>Period</SectionTitle>
        <Segmented
          options={PERIODS.map((p) => ({ value: p, label: p }))}
          value={match.period}
          onChange={match.setPeriod}
          testIDPrefix="live-period"
        />
        <View style={styles.row}>
          <Button
            label="Next period ▸"
            size="lg"
            onPress={match.nextPeriod}
            style={{ flex: 2 }}
            testID="live-next-period"
          />
          <Button
            label="Added −"
            onPress={() => match.setAddedMin(match.addedMin - 1)}
            style={{ flex: 1 }}
          />
          <Text style={styles.added}>+{match.addedMin}</Text>
          <Button
            label="Added +"
            onPress={() => match.setAddedMin(match.addedMin + 1)}
            style={{ flex: 1 }}
            testID="live-added-plus"
          />
        </View>
      </Card>
    </>
  );

  const secondary = (
    <>
      <View style={styles.row}>
        <Button
          label={muted ? 'Mic muted' : 'Mic on'}
          variant={muted ? 'danger' : 'secondary'}
          size="lg"
          onPress={toggleMute}
          style={{ flex: 1 }}
          testID="live-mute"
        />
        <Button
          label="Switch camera"
          size="lg"
          onPress={() => void engine.switchCamera()}
          style={{ flex: 1 }}
        />
      </View>
      <Card>
        <SectionTitle>Overlays</SectionTitle>
        <View style={styles.toggles}>
          {[...LAYER_IDS].reverse().map((id) => {
            const on = preset.layout[id].visible;
            return (
              <Button
                key={id}
                label={`${LAYER_LABELS[id]} ${on ? 'ON' : 'OFF'}`}
                variant={on ? 'ok' : 'secondary'}
                size="lg"
                onPress={() => setLayout(id, { visible: !on })}
                style={styles.toggle}
                testID={`live-toggle-${id}`}
              />
            );
          })}
        </View>
      </Card>
    </>
  );

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View
        style={[
          styles.statusBar,
          status.status === 'live' && styles.statusLive,
          status.status === 'reconnecting' && styles.statusReconnecting,
          status.status === 'failed' && styles.statusFailed,
        ]}
        testID="live-status"
      >
        <Text style={styles.statusText}>
          {status.status === 'live' ? '● ' : ''}
          {STATUS_LABEL[status.status]}
        </Text>
        <Text style={styles.statText}>{formatDuration(stats?.durationSec ?? 0)}</Text>
        <Text style={styles.statText} testID="live-stats">
          {status.status === 'reconnecting'
            ? 'no signal'
            : stats
              ? `${stats.bitrateKbps} kbps · ${stats.fps} fps`
              : '-'}
        </Text>
        {status.status === 'reconnecting' ? (
          <Text style={styles.statText} testID="live-reconnect">
            {`Attempt ${status.attempt ?? 1}${status.secondsLeft !== undefined ? ` · ${status.secondsLeft} s left` : ''}`}
          </Text>
        ) : null}
        {status.status === 'failed' && status.message ? (
          <Text style={styles.statText}>{status.message}</Text>
        ) : null}
      </View>

      {status.status === 'reconnecting' ? (
        <Banner
          level="warn"
          text="Connection lost. Reconnecting automatically; the camera keeps running. Viewers will see the stream resume."
        />
      ) : null}
      {warnings.map((w) => (
        <Banner key={w.id} level={w.level} text={w.text} testID={`live-warning-${w.id}`} />
      ))}
      {active ? (
        <Text style={styles.tip} testID="live-tip">
          Stay in SuperLive while live. Leaving the app pauses the camera and viewers see “Be right
          back”.
        </Text>
      ) : null}
      <YouTubeLiveCard streamActive={active} />

      <View style={[styles.main, side && styles.mainSide]}>
        <View style={[styles.col, side && { flex: 1 }]}>
          <PreviewBox orientation={orientation} maxHeight={360} />
          {side ? secondary : primary}
        </View>
        <View style={[styles.col, side && { flex: 1 }]}>
          {side ? primary : secondary}
          {active ? (
            <Button
              label="Stop stream"
              variant="danger"
              size="xl"
              onPress={() => void onStop()}
              testID="live-stop"
            />
          ) : youtubeBroadcast ? null : (
            <Button
              label="Go Live"
              variant="danger"
              size="xl"
              onPress={() => router.replace('/go-live')}
              testID="live-golive"
            />
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function TeamScore({
  side,
  name,
  color,
  score,
  onChange,
}: {
  side: Side;
  name: string;
  color: string;
  score: number;
  onChange: (side: Side, delta: number) => void;
}) {
  return (
    <View style={styles.team}>
      <View style={[styles.teamBar, { backgroundColor: color }]} />
      <Text style={styles.teamName} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.score} testID={`live-score-${side}`}>
        {score}
      </Text>
      <Button
        label="+1"
        variant="primary"
        size="xl"
        onPress={() => onChange(side, 1)}
        style={{ alignSelf: 'stretch' }}
        testID={`live-${side}-plus`}
      />
      <Button
        label="−1"
        size="md"
        onPress={() => onChange(side, -1)}
        style={{ alignSelf: 'stretch' }}
        testID={`live-${side}-minus`}
      />
    </View>
  );
}

function Banner({
  level,
  text,
  testID,
}: {
  level: Warning['level'];
  text: string;
  testID?: string;
}) {
  return (
    <View
      style={[styles.banner, level === 'danger' ? styles.bannerDanger : styles.bannerWarn]}
      testID={testID}
    >
      <Text style={styles.bannerText}>{text}</Text>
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
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  statusBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceHigh,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  statusLive: { backgroundColor: colors.accent },
  statusReconnecting: { backgroundColor: '#B26A00' },
  statusFailed: { backgroundColor: '#8B1E2B' },
  banner: { borderRadius: 10, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bannerWarn: { backgroundColor: '#5A4310' },
  bannerDanger: { backgroundColor: '#6B1A1A' },
  bannerText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  tip: { color: colors.textMuted, fontSize: 13 },
  statusText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  statText: { color: '#fff', fontSize: 15, fontVariant: ['tabular-nums'] },
  main: { gap: spacing.md },
  mainSide: { flexDirection: 'row', alignItems: 'flex-start' },
  col: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggle: { flexGrow: 1, minWidth: 140 },
  scoreRow: { flexDirection: 'row', gap: spacing.md },
  team: { flex: 1, alignItems: 'center', gap: spacing.sm },
  teamBar: { height: 6, alignSelf: 'stretch', borderRadius: 3 },
  teamName: { color: colors.text, fontSize: 18, fontWeight: '700' },
  score: { color: colors.text, fontSize: 64, fontWeight: '900', fontVariant: ['tabular-nums'] },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  clock: { color: colors.text, fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'] },
  extra: { color: colors.warn, fontSize: 28, fontWeight: '800' },
  added: { color: colors.warn, fontSize: 18, fontWeight: '800', minWidth: 32, textAlign: 'center' },
});
