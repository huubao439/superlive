import { Image, StyleSheet, Text, View } from 'react-native';

import {
  Button,
  ColorPicker,
  Field,
  SectionTitle,
  Segmented,
  Stepper,
  ToggleRow,
} from '../../components/ui';
import { pickImage } from '../../lib/images';
import {
  anchorPosition,
  ESTIMATED_SIZE,
  layerRect,
  MAX_SCALE,
  MIN_SCALE,
  type Anchor,
  type Orientation,
} from '../../overlay/geometry';
import type { LayerImage } from '../../overlay/layers';
import { LAYER_LABELS, type LayerId, type OverlayPreset, type Team } from '../../overlay/types';
import { usePresetStore } from '../../store/presetStore';
import { colors, spacing } from '../../theme';

type Props = {
  id: LayerId;
  preset: OverlayPreset;
  image: LayerImage | undefined;
  orientation: Orientation;
};

const ANCHORS: { value: Anchor; label: string }[] = [
  { value: 'tl', label: '↖' },
  { value: 'tc', label: '↑' },
  { value: 'tr', label: '↗' },
  { value: 'center', label: '•' },
  { value: 'bl', label: '↙' },
  { value: 'bc', label: '↓' },
  { value: 'br', label: '↘' },
];

/** Properties of the selected layer: visibility, position shortcuts, size and its content. */
export function LayerPanel({ id, preset, image, orientation }: Props) {
  const setLayout = usePresetStore((s) => s.setLayout);
  const layout = preset.layout[id];
  const rect = layerRect(layout, image ?? ESTIMATED_SIZE[id], orientation);

  return (
    <View style={styles.panel} testID={`panel-${id}`}>
      <SectionTitle>{LAYER_LABELS[id]}</SectionTitle>
      <ToggleRow
        label="Show on stream"
        value={layout.visible}
        onChange={(visible) => setLayout(id, { visible })}
        testID={`panel-visible-${id}`}
      />
      <View style={styles.anchors}>
        {ANCHORS.map((a) => (
          <Button
            key={a.value}
            label={a.label}
            size="sm"
            onPress={() => setLayout(id, anchorPosition(a.value, rect.w, rect.h))}
          />
        ))}
      </View>
      {id === 'ticker' ? (
        <>
          <Stepper
            label="Width"
            value={layout.widthFrac ?? 1}
            step={0.05}
            min={0.2}
            max={1}
            format={pct}
            onChange={(widthFrac) => setLayout(id, { widthFrac })}
          />
          <Stepper
            label="Height"
            value={layout.scale}
            step={0.1}
            min={MIN_SCALE}
            max={2}
            format={pct}
            onChange={(scale) => setLayout(id, { scale })}
          />
        </>
      ) : (
        <Stepper
          label="Size"
          value={layout.scale}
          step={0.1}
          min={MIN_SCALE}
          max={MAX_SCALE}
          format={pct}
          onChange={(scale) => setLayout(id, { scale })}
        />
      )}
      <View style={styles.divider} />
      {id === 'scoreboard' && <ScoreboardFields preset={preset} />}
      {id === 'logo' && <LogoFields preset={preset} />}
      {id === 'banner' && <BannerFields preset={preset} />}
      {id === 'ticker' && <TickerFields preset={preset} />}
      {id === 'poster' && <PosterFields preset={preset} />}
    </View>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

function ScoreboardFields({ preset }: { preset: OverlayPreset }) {
  const update = usePresetStore((s) => s.updateScoreboard);
  const sb = preset.scoreboard;
  return (
    <>
      <Segmented
        options={[
          { value: 'compact', label: 'Compact (top-left)' },
          { value: 'centered', label: 'Centred top bar' },
        ]}
        value={sb.style}
        onChange={(style) => update({ style })}
        testIDPrefix="sb-style"
      />
      <Field
        label="Tournament (optional)"
        value={sb.tournament}
        onChangeText={(tournament) => update({ tournament })}
        placeholder="e.g. OTSV League"
        testID="sb-tournament"
      />
      <Stepper
        label="Half length"
        value={sb.halfLengthMin}
        min={5}
        max={60}
        format={(v) => `${v} min`}
        onChange={(halfLengthMin) => update({ halfLengthMin })}
      />
      <TeamFields side="home" team={sb.home} />
      <TeamFields side="away" team={sb.away} />
    </>
  );
}

function TeamFields({ side, team }: { side: 'home' | 'away'; team: Team }) {
  const updateTeam = usePresetStore((s) => s.updateTeam);
  const set = (patch: Partial<Team>) => updateTeam(side, patch);
  const pickLogo = async () => {
    const uri = await safePick({ maxSize: 512, format: 'png' });
    if (uri) set({ logoUri: uri });
  };
  return (
    <View style={styles.team}>
      <Text style={styles.teamTitle}>{side === 'home' ? 'Home team' : 'Away team'}</Text>
      <View style={styles.row}>
        <View style={{ flex: 3 }}>
          <Field
            label="Name"
            value={team.name}
            onChangeText={(name) => set({ name })}
            testID={`team-${side}-name`}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Code"
            value={team.code}
            maxLength={3}
            autoCapitalize="characters"
            onChangeText={(code) => set({ code: code.toUpperCase() })}
            testID={`team-${side}-code`}
          />
        </View>
      </View>
      <ColorPicker label="Colour" value={team.color} onChange={(color) => set({ color })} />
      <ImageRow
        uri={team.logoUri}
        onPick={() => void pickLogo()}
        onClear={() => set({ logoUri: null })}
        label="Team logo"
        testID={`team-${side}-logo`}
      />
    </View>
  );
}

function LogoFields({ preset }: { preset: OverlayPreset }) {
  const update = usePresetStore((s) => s.updateLogo);
  const pick = async () => {
    const uri = await safePick({ maxSize: 512, format: 'png' });
    if (uri) update({ uri });
  };
  return (
    <>
      <ImageRow
        uri={preset.logo.uri}
        onPick={() => void pick()}
        onClear={() => update({ uri: null })}
        label="Logo / watermark (PNG with transparency works best)"
        testID="logo-image"
      />
      <Stepper
        label="Opacity"
        value={preset.logo.opacity}
        step={0.1}
        min={0.1}
        max={1}
        format={pct}
        onChange={(opacity) => update({ opacity })}
      />
    </>
  );
}

function BannerFields({ preset }: { preset: OverlayPreset }) {
  const update = usePresetStore((s) => s.updateBanner);
  const b = preset.banner;
  return (
    <>
      <Field
        label="Title"
        value={b.title}
        onChangeText={(title) => update({ title })}
        testID="banner-title"
      />
      <Field
        label="Subtitle"
        value={b.subtitle}
        onChangeText={(subtitle) => update({ subtitle })}
        testID="banner-subtitle"
      />
      <ColorPicker
        label="Background"
        value={b.bgColor}
        onChange={(bgColor) => update({ bgColor })}
      />
      <ColorPicker
        label="Text"
        value={b.textColor}
        onChange={(textColor) => update({ textColor })}
      />
    </>
  );
}

function TickerFields({ preset }: { preset: OverlayPreset }) {
  const update = usePresetStore((s) => s.updateTicker);
  const t = preset.ticker;
  return (
    <>
      <Field
        label="Ticker text"
        value={t.text}
        onChangeText={(text) => update({ text })}
        multiline
        testID="ticker-text"
      />
      <Stepper
        label="Speed"
        value={t.speed}
        step={0.02}
        min={0.02}
        max={0.3}
        format={(v) => `${Math.round(v * 100)}`}
        onChange={(speed) => update({ speed })}
      />
      <ColorPicker
        label="Background"
        value={t.bgColor}
        onChange={(bgColor) => update({ bgColor })}
      />
      <ColorPicker
        label="Text"
        value={t.textColor}
        onChange={(textColor) => update({ textColor })}
      />
    </>
  );
}

function PosterFields({ preset }: { preset: OverlayPreset }) {
  const update = usePresetStore((s) => s.updatePoster);
  const pick = async () => {
    const uri = await safePick({ maxSize: 1920, format: 'jpeg' });
    if (uri) update({ uri });
  };
  return (
    <>
      <ImageRow
        uri={preset.poster.uri}
        onPick={() => void pick()}
        onClear={() => update({ uri: null })}
        label="Poster image (lineup, sponsor card)"
        testID="poster-image"
      />
      <Field
        label="Caption (optional)"
        value={preset.poster.caption}
        onChangeText={(caption) => update({ caption })}
        testID="poster-caption"
      />
    </>
  );
}

function ImageRow({
  uri,
  label,
  onPick,
  onClear,
  testID,
}: {
  uri: string | null;
  label: string;
  onPick: () => void;
  onClear: () => void;
  testID?: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <View style={styles.thumb}>
          {uri ? (
            <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          ) : null}
        </View>
        <Button
          label={uri ? 'Change…' : 'Choose image…'}
          size="sm"
          onPress={onPick}
          testID={testID}
        />
        {uri ? <Button label="Remove" size="sm" variant="ghost" onPress={onClear} /> : null}
      </View>
    </View>
  );
}

async function safePick(opts: Parameters<typeof pickImage>[0]): Promise<string | null> {
  try {
    return await pickImage(opts);
  } catch (e) {
    console.warn('[editor] image pick failed', e);
    return null;
  }
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  anchors: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  team: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  teamTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});
