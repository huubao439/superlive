import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassSheet } from '../platforms/components';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import {
  effectiveFps,
  FPS_OPTIONS,
  QUALITY_IDS,
  QUALITY_PRESETS,
  qualityLabel,
  qualityRequirement,
  type Fps,
} from '../../stream/quality';
import { colors, radius, spacing } from '../../theme';

export type VideoSheet = 'quality' | 'fps' | null;

/** The Video Quality and FPS bottom sheets of the setup screen. Render last, over the page. */
export function VideoSettingsSheets({
  open,
  onOpen,
}: {
  open: VideoSheet;
  onOpen: (sheet: VideoSheet) => void;
}) {
  const { quality, fps, setQuality, setFps } = useLiveSettingsStore();
  if (open === 'quality') {
    return (
      <GlassSheet
        title="Video Quality"
        onClose={() => onOpen(null)}
        maxHeight="85%"
        testID="sheet-quality"
      >
        <Text style={s.fpsLine}>
          Your current FPS setting is {fps} FPS{' '}
          <Text style={s.link} onPress={() => onOpen('fps')} testID="quality-change-fps">
            Change
          </Text>
        </Text>
        {QUALITY_IDS.map((id) => {
          const p = QUALITY_PRESETS[id];
          const req = qualityRequirement(id, fps);
          return (
            <RadioCard
              key={id}
              title={qualityLabel(id, fps)}
              body={`${p.description}${p.maxFps < fps ? `, up to ${p.maxFps} FPS` : ''}. Requires ${req.uploadMbps.toFixed(1)} Mbps upload speed (consumes about ${req.gbPerHour.toFixed(2)} GB/hour)`}
              selected={quality === id}
              onPress={() => {
                setQuality(id);
                onOpen(null);
              }}
              testID={`quality-${id}`}
            />
          );
        })}
      </GlassSheet>
    );
  }
  if (open === 'fps') {
    return (
      <GlassSheet title="FPS" onClose={() => onOpen(null)} maxHeight="85%" testID="sheet-fps">
        {FPS_OPTIONS.map((f: Fps) => {
          const max = QUALITY_PRESETS[quality].maxFps;
          return (
            <RadioCard
              key={f}
              title={`${f} FPS`}
              body={
                f > max
                  ? `Not available at ${QUALITY_PRESETS[quality].badge}: up to ${max} FPS`
                  : FPS_HINT[f]
              }
              selected={effectiveFps(quality, fps) === f}
              disabled={f > max}
              onPress={() => {
                setFps(f);
                onOpen(null);
              }}
              testID={`fps-${f}`}
            />
          );
        })}
        <Text style={s.fpsLine}>Your current FPS setting is {effectiveFps(quality, fps)} FPS</Text>
      </GlassSheet>
    );
  }
  return null;
}

const FPS_HINT: Record<Fps, string> = {
  24: 'Film look, lowest data use',
  25: 'PAL standard (Europe, Asia)',
  30: 'Recommended for most streams',
  50: 'Smooth motion, PAL regions. Uses about 50% more data',
  60: 'Smoothest motion for fast sports. Uses about 50% more data',
};

function RadioCard({
  title,
  body,
  selected,
  disabled,
  onPress,
  testID,
}: {
  title: string;
  body: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled }}
      testID={testID}
      style={({ pressed }) => [
        s.card,
        selected && s.cardOn,
        disabled && { opacity: 0.4 },
        pressed && { backgroundColor: 'rgba(255,255,255,0.06)' },
      ]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.body}>{body}</Text>
      </View>
      <View style={[s.radio, selected && s.radioOn]}>
        {selected ? <View style={s.radioDot} /> : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  fpsLine: { color: colors.textMuted, fontSize: 15 },
  link: { color: colors.link, fontWeight: '700' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  cardOn: { borderColor: colors.accent, backgroundColor: 'rgba(255,31,31,0.08)' },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  body: { color: colors.textMuted, fontSize: 14, lineHeight: 19 },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#5A1A1A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.accent },
});
