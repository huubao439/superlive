import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button, Card, SectionTitle, Segmented } from '../components/ui';
import { engine } from '../engine';
import { PreviewBox } from '../features/live/PreviewBox';
import { useEnginePreview } from '../features/live/useEnginePreview';
import { confirm } from '../lib/confirm';
import { getStreamKey, useDestinationStore } from '../store/destinationStore';
import { isStreamActive, useEngineStore } from '../store/engineStore';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useMatchStore } from '../store/matchStore';
import { usePresetStore } from '../store/presetStore';
import { PLATFORM_LABELS } from '../stream/destinations';
import { QUALITY_IDS, QUALITY_PRESETS } from '../stream/quality';
import { colors, spacing } from '../theme';

export default function GoLiveScreen() {
  const config = useEnginePreview();
  const { quality, orientation, source, setQuality, setOrientation, setSource } =
    useLiveSettingsStore();
  const destinations = useDestinationStore((s) => s.destinations);
  const selectedId = useDestinationStore((s) => s.selectedId);
  const selectDestination = useDestinationStore((s) => s.select);
  const presets = usePresetStore((s) => s.presets);
  const activeId = usePresetStore((s) => s.activeId);
  const selectPreset = usePresetStore((s) => s.selectPreset);
  const status = useEngineStore((s) => s.status.status);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { width } = useWindowDimensions();
  const wide = width >= 1000;

  const destination = destinations.find((d) => d.id === selectedId);

  const onStart = async () => {
    setError(null);
    if (!destination) {
      setError('Pick a destination first.');
      return;
    }
    setStarting(true);
    try {
      const key = await getStreamKey(destination.id);
      if (!key)
        throw new Error(
          `No stream key saved for "${destination.name}". Edit the destination and paste it.`,
        );
      await engine.startStream(destination.serverUrl, key);
      router.replace('/live-control');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStarting(false);
    }
  };

  const onNewMatch = async () => {
    if (await confirm('Start a new match?', 'Score, clock and period are reset.', 'Reset')) {
      useMatchStore.getState().newMatch();
    }
  };

  const active = isStreamActive(status);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={[styles.main, wide && styles.mainWide]}>
        <View style={[styles.col, wide && { flex: 3 }]}>
          <PreviewBox orientation={orientation} showLog />
          <Text style={styles.meta} testID="golive-config">
            Output {config.width}×{config.height} @ {config.fps} fps · {config.bitrateKbps} kbps
          </Text>
        </View>

        <View style={[styles.col, wide && { flex: 2 }]}>
          <Card>
            <SectionTitle>Source</SectionTitle>
            <Segmented
              options={[
                { value: 'camera', label: 'Camera' },
                { value: 'testPattern', label: 'Test pattern' },
              ]}
              value={source}
              onChange={setSource}
              testIDPrefix="source"
            />
            <SectionTitle>Quality</SectionTitle>
            <Segmented
              options={QUALITY_IDS.map((id) => ({
                value: id,
                label: QUALITY_PRESETS[id].label,
                hint: QUALITY_PRESETS[id].hint,
              }))}
              value={quality}
              onChange={setQuality}
              testIDPrefix="quality"
            />
            <SectionTitle>Orientation</SectionTitle>
            <Segmented
              options={[
                { value: 'landscape', label: 'Landscape' },
                { value: 'portrait', label: 'Portrait' },
              ]}
              value={orientation}
              onChange={setOrientation}
            />
          </Card>

          <Card>
            <SectionTitle
              right={
                <Button
                  label="Manage"
                  size="sm"
                  variant="ghost"
                  onPress={() => router.push('/destinations')}
                />
              }
            >
              Destination
            </SectionTitle>
            {destinations.length === 0 ? (
              <Text style={styles.warn}>No destinations yet. Add one with Manage.</Text>
            ) : (
              destinations.map((d) => (
                <Pressable
                  key={d.id}
                  onPress={() => selectDestination(d.id)}
                  style={[styles.option, d.id === selectedId && styles.optionOn]}
                  testID={`golive-dest-${d.name}`}
                >
                  <Text style={styles.optionText}>{d.name}</Text>
                  <Text style={styles.optionHint}>{PLATFORM_LABELS[d.platform]}</Text>
                </Pressable>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle
              right={
                <Button
                  label="Edit"
                  size="sm"
                  variant="ghost"
                  onPress={() => router.push('/overlay-editor')}
                />
              }
            >
              Overlay preset
            </SectionTitle>
            <View style={styles.chips}>
              {presets.map((p) => (
                <Button
                  key={p.id}
                  label={p.name}
                  size="sm"
                  variant={p.id === activeId ? 'primary' : 'secondary'}
                  onPress={() => selectPreset(p.id)}
                />
              ))}
            </View>
            <Button
              label="New match (reset score & clock)"
              size="sm"
              variant="ghost"
              onPress={() => void onNewMatch()}
            />
          </Card>

          {error ? (
            <Text style={styles.error} testID="golive-error">
              {error}
            </Text>
          ) : null}
          {active ? (
            <Button
              label="● Live: open Live Control"
              variant="danger"
              size="xl"
              onPress={() => router.replace('/live-control')}
            />
          ) : (
            <Button
              label={starting ? 'Connecting…' : 'Start stream'}
              variant="danger"
              size="xl"
              onPress={() => void onStart()}
              disabled={starting || !destination}
              testID="golive-start"
            />
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md },
  main: { gap: spacing.md },
  mainWide: { flexDirection: 'row', alignItems: 'flex-start' },
  col: { gap: spacing.md },
  meta: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  warn: { color: colors.warn, fontSize: 14 },
  error: {
    color: '#fff',
    backgroundColor: colors.accent,
    padding: spacing.sm,
    borderRadius: 8,
    fontSize: 14,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.sm,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: '#13254A' },
  optionText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  optionHint: { color: colors.textMuted, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
