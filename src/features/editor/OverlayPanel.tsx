import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ImageRow, safePickImage } from '../../components/ImageRow';
import { kitStyles, RedButton } from '../../components/kit';
import { Button, ColorPicker, Field, Segmented, Stepper } from '../../components/ui';
import {
  anchorPosition,
  estimatedSize,
  layerRect,
  MAX_SCALE,
  MIN_SCALE,
  type Anchor,
  type Orientation,
} from '../../overlay/geometry';
import { HTML_TEMPLATES } from '../../overlay/html/templates';
import { VARIABLES } from '../../overlay/html/variables';
import type { LayerImage } from '../../overlay/layers';
import {
  KIND_LABELS,
  type BannerOverlay,
  type HtmlOverlay,
  type ImageOverlay,
  type Overlay,
  type ScoreboardOverlay,
  type Team,
  type TickerOverlay,
  type WebOverlay,
} from '../../overlay/types';
import { normalizeUrl } from '../../overlay/defaults';
import {
  hasOwnTeams,
  ownTournament,
  scoreboardSetup,
  withTeamPatch,
} from '../../overlay/scoreboardTeams';
import { confirm } from '../../lib/confirm';
import { useMatchStore } from '../../store/matchStore';
import { useOverlayImageStore } from '../../store/overlayImageStore';
import { useOverlayStore } from '../../store/overlayStore';
import { colors, radius, spacing } from '../../theme';
import { TeamFields } from '../teams/TeamFields';
import { mark, useT } from '../../i18n';

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** The "Edit" sheet: name and everything about the overlay's content. */
export function OverlayContentFields({ overlay }: { overlay: Overlay }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  const renderError = useOverlayImageStore((s) => s.errors[overlay.id]);
  return (
    <View style={styles.panel} testID="overlay-panel">
      <Text style={kitStyles.sectionLabel}>{KIND_LABELS[overlay.kind]}</Text>
      <Field
        label={t('Name')}
        value={overlay.name}
        onChangeText={(name) => update(overlay.id, { name })}
        testID="ov-name"
      />
      {overlay.kind === 'scoreboard' && <ScoreboardFields overlay={overlay} />}
      {overlay.kind === 'html' && <HtmlFields overlay={overlay} error={renderError} />}
      {overlay.kind === 'web' && <WebFields overlay={overlay} error={renderError} />}
      {overlay.kind === 'image' && <ImageFields overlay={overlay} />}
      {overlay.kind === 'banner' && <BannerFields overlay={overlay} />}
      {overlay.kind === 'ticker' && <TickerFields overlay={overlay} />}
    </View>
  );
}

/**
 * Scoreboard: style, tournament and both teams (name, code, colour, logo) right here. They are
 * this scoreboard's own: the Teams screen and other overlays are not changed.
 */
function ScoreboardFields({ overlay }: { overlay: ScoreboardOverlay }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  const setup = useMatchStore((s) => s.setup);
  const own = scoreboardSetup(setup, overlay);
  const setTeam = (side: 'home' | 'away', patch: Partial<Team>) =>
    update(overlay.id, { teams: withTeamPatch(setup, overlay, side, patch) });
  return (
    <>
      <Segmented
        options={[
          { value: 'classic', label: mark('Classic') },
          { value: 'compact', label: mark('Bar') },
          { value: 'centered', label: mark('Wide') },
        ]}
        value={overlay.style}
        onChange={(style) => update(overlay.id, { style })}
        testIDPrefix="sb-style"
      />
      <Field
        label={t('Tournament (optional)')}
        value={own.tournament}
        onChangeText={(tournament) =>
          update(overlay.id, { tournament: ownTournament(setup, tournament) })
        }
        placeholder={t('e.g. Sunday League')}
        testID="sb-tournament"
      />
      <View style={styles.teamCard}>
        <TeamFields side="home" team={own.home} onChange={(p) => setTeam('home', p)} />
      </View>
      <View style={styles.teamCard}>
        <TeamFields side="away" team={own.away} onChange={(p) => setTeam('away', p)} />
      </View>
      <Text style={kitStyles.muted}>
        {t(
          'These apply to this scoreboard only. The Teams screen holds the defaults used by new scoreboards and HTML overlays ({a}, {b}…).',
          { a: '{{homeName}}', b: '{{awayCode}}' },
        )}
      </Text>
      {hasOwnTeams(overlay) ? (
        <Button
          label={t("Use the Teams screen's names and logos")}
          size="sm"
          variant="ghost"
          onPress={() => update(overlay.id, { teams: undefined, tournament: undefined })}
          testID="sb-teams-reset"
        />
      ) : null}
    </>
  );
}

function HtmlFields({ overlay, error }: { overlay: HtmlOverlay; error?: string }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  const [showVars, setShowVars] = useState(false);
  return (
    <>
      <Text style={styles.label}>{t('HTML + CSS')}</Text>
      <TextInput
        value={overlay.html}
        onChangeText={(html) => update(overlay.id, { html })}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        textAlignVertical="top"
        style={styles.code}
        testID="html-code"
      />
      {error ? (
        <Text style={styles.error} testID="html-error">
          {t('Render failed: {error}', { error })}
        </Text>
      ) : null}
      <Text style={kitStyles.muted}>
        {t(
          'Write any HTML with a {style} block. The background is transparent. Scripts are not run. Web fonts and images load from the internet (images need CORS). Size it with Resize.',
          { style: '<style>' },
        )}
      </Text>
      <Button
        label={showVars ? t('Hide live data placeholders') : t('Live data placeholders…')}
        size="sm"
        variant="ghost"
        onPress={() => setShowVars(!showVars)}
        testID="html-vars"
      />
      {showVars ? (
        <View style={styles.vars}>
          {VARIABLES.map((v) => (
            <Text key={v.name} style={styles.varRow} selectable>
              <Text style={styles.varName}>{`{{${v.name}}}`}</Text> {t(v.hint)}
            </Text>
          ))}
        </View>
      ) : null}
      <Text style={styles.label}>{t('Start again from a template')}</Text>
      <View style={styles.row}>
        {HTML_TEMPLATES.map((tpl) => (
          <Button
            key={tpl.id}
            label={t(tpl.name)}
            size="sm"
            onPress={() =>
              update(overlay.id, { html: tpl.html, width: tpl.width, height: tpl.height })
            }
          />
        ))}
      </View>
    </>
  );
}

/** Embed URL: the address, how often it is re-captured and whether its background shows. */
function WebFields({ overlay, error }: { overlay: WebOverlay; error?: string }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  const [url, setUrl] = useState(overlay.url);
  const commit = () => {
    const next = normalizeUrl(url);
    if (next !== overlay.url) update(overlay.id, { url: next });
    setUrl(next);
  };
  return (
    <>
      <Field
        label={t('Page address (URL)')}
        value={url}
        onChangeText={setUrl}
        onBlur={commit}
        onSubmitEditing={commit}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder={'https://example.com/widget'}
        testID="web-url"
      />
      <Text style={styles.label}>{t('Refresh every')}</Text>
      <Segmented
        options={[
          { value: '5', label: '5 s' },
          { value: '10', label: '10 s' },
          { value: '30', label: '30 s' },
          { value: '60', label: '1 min' },
        ]}
        value={String(overlay.refreshSec)}
        onChange={(v) => update(overlay.id, { refreshSec: Number(v) })}
        testIDPrefix="web-refresh"
      />
      <Segmented
        options={[
          { value: 'clear', label: mark('See-through') },
          { value: 'white', label: t('White page') },
        ]}
        value={overlay.transparent ? 'clear' : 'white'}
        onChange={(v) => update(overlay.id, { transparent: v === 'clear' })}
        testIDPrefix="web-bg"
      />
      <HtmlSizeFields overlay={overlay} />
      <Text style={kitStyles.muted}>
        {t(
          'The page runs with its scripts in a hidden browser and is captured into the stream. Pages with a transparent background show only their content.',
        )}
      </Text>
      {error ? (
        <Text style={styles.error} testID="web-error">
          {error}
        </Text>
      ) : null}
    </>
  );
}

function ImageFields({ overlay }: { overlay: ImageOverlay }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  const pick = async () => {
    const img = await safePickImage({ maxSize: 1920, format: 'png' });
    if (img) update(overlay.id, { uri: img.uri, w: img.width, h: img.height });
  };
  return (
    <>
      <ImageRow
        uri={overlay.uri}
        onPick={() => void pick()}
        label={t('Picture')}
        testID="image-pick"
      />
      <Stepper
        label={t('Opacity')}
        value={overlay.opacity}
        step={0.1}
        min={0.1}
        max={1}
        format={pct}
        onChange={(opacity) => update(overlay.id, { opacity })}
      />
    </>
  );
}

function BannerFields({ overlay }: { overlay: BannerOverlay }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  return (
    <>
      <Field
        label={t('Title')}
        value={overlay.title}
        onChangeText={(title) => update(overlay.id, { title })}
        testID="banner-title"
      />
      <Field
        label={t('Subtitle')}
        value={overlay.subtitle}
        onChangeText={(subtitle) => update(overlay.id, { subtitle })}
        testID="banner-subtitle"
      />
      <ColorPicker
        label={t('Background')}
        value={overlay.bgColor}
        onChange={(bgColor) => update(overlay.id, { bgColor })}
      />
      <ColorPicker
        label={t('Text')}
        value={overlay.textColor}
        onChange={(textColor) => update(overlay.id, { textColor })}
      />
    </>
  );
}

function TickerFields({ overlay }: { overlay: TickerOverlay }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  return (
    <>
      <Field
        label={t('Ticker text')}
        value={overlay.text}
        onChangeText={(text) => update(overlay.id, { text })}
        multiline
        testID="ticker-text"
      />
      <Stepper
        label={t('Speed')}
        value={overlay.speed}
        step={0.02}
        min={0.02}
        max={0.3}
        format={(v) => `${Math.round(v * 100)}`}
        onChange={(speed) => update(overlay.id, { speed })}
      />
      <ColorPicker
        label={t('Background')}
        value={overlay.bgColor}
        onChange={(bgColor) => update(overlay.id, { bgColor })}
      />
      <ColorPicker
        label={t('Text')}
        value={overlay.textColor}
        onChange={(textColor) => update(overlay.id, { textColor })}
      />
    </>
  );
}

/** The "Zoom" sheet (the ticker also gets its box width). */
export function ZoomFields({ overlay }: { overlay: Overlay }) {
  const t = useT();
  const setLayout = useOverlayStore((s) => s.setLayout);
  const { layout, id } = overlay;
  return overlay.kind === 'ticker' ? (
    <>
      <Stepper
        label={t('Width')}
        value={layout.widthFrac ?? 1}
        step={0.05}
        min={0.2}
        max={1}
        format={pct}
        onChange={(widthFrac) => setLayout(id, { widthFrac })}
      />
      <Stepper
        label={t('Height')}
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
      label={t('Zoom')}
      value={layout.scale}
      step={0.05}
      min={MIN_SCALE}
      max={MAX_SCALE}
      format={pct}
      onChange={(scale) => setLayout(id, { scale })}
    />
  );
}

const ANCHORS: { value: Anchor; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { value: 'tl', icon: 'arrow-up-outline', label: mark('Top left') },
  { value: 'tc', icon: 'arrow-up-outline', label: mark('Top') },
  { value: 'tr', icon: 'arrow-up-outline', label: mark('Top right') },
  { value: 'center', icon: 'ellipse-outline', label: mark('Centre') },
  { value: 'bl', icon: 'arrow-down-outline', label: mark('Bottom left') },
  { value: 'bc', icon: 'arrow-down-outline', label: mark('Bottom') },
  { value: 'br', icon: 'arrow-down-outline', label: mark('Bottom right') },
];
const ROTATE: Partial<Record<Anchor, string>> = {
  tl: '-45deg',
  tr: '45deg',
  bl: '45deg',
  br: '-45deg',
};

/** The "Position" sheet: snap to a corner, an edge or the centre (inside the safe area). */
export function PositionFields({
  overlay,
  image,
  orientation,
}: {
  overlay: Overlay;
  image: LayerImage | undefined;
  orientation: Orientation;
}) {
  const t = useT();
  const setLayout = useOverlayStore((s) => s.setLayout);
  const rect = layerRect(overlay.layout, image ?? estimatedSize(overlay), orientation);
  return (
    <View style={styles.anchors}>
      {ANCHORS.map((a) => (
        <Pressable
          key={a.value}
          onPress={() => setLayout(overlay.id, anchorPosition(a.value, rect.w, rect.h))}
          disabled={overlay.locked}
          accessibilityLabel={t(a.label)}
          style={({ pressed }) => [
            styles.anchor,
            pressed && { backgroundColor: colors.surfaceHigh },
            overlay.locked && { opacity: 0.4 },
          ]}
          testID={`ov-anchor-${a.value}`}
        >
          <Ionicons
            name={a.icon}
            size={22}
            color="#fff"
            style={{ transform: [{ rotate: ROTATE[a.value] ?? '0deg' }] }}
          />
          <Text style={styles.anchorText}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The "Resize" sheet for HTML overlays: the box size in 1080p frame pixels. */
export function HtmlSizeFields({ overlay }: { overlay: HtmlOverlay | WebOverlay }) {
  const t = useT();
  const update = useOverlayStore((s) => s.update);
  const field = (key: 'width' | 'height', label: string) => (
    <View style={{ flex: 1 }}>
      <Field
        label={label}
        value={String(overlay[key])}
        keyboardType="number-pad"
        onChangeText={(v) => {
          const n = Number(v.replace(/\D/g, ''));
          if (n > 0) update(overlay.id, { [key]: Math.min(n, 3840) });
        }}
        testID={`html-${key}`}
      />
    </View>
  );
  return (
    <>
      <Text style={kitStyles.muted}>
        {t('Size of the page in frame pixels (the frame is 1920 × 1080). Zoom scales it on top.')}
      </Text>
      <View style={styles.row}>
        {field('width', 'Width')}
        {field('height', 'Height')}
      </View>
    </>
  );
}

const NO_ITEMS: Overlay[] = [];

/** The "Layer" sheet: this overlay's items, top first; tap to edit, eye to show/hide, arrows to reorder. */
export function LayerList({
  groupId,
  selected,
  onSelect,
  onDeleted,
  startPicking = false,
}: {
  groupId: string;
  selected: string | null;
  onSelect: (id: string) => void;
  /** After a multi-delete (the selection may be gone). */
  onDeleted?: () => void;
  /** Open straight in select mode. */
  startPicking?: boolean;
}) {
  const t = useT();
  // Select mode: ticked item ids (null = normal mode).
  const [picked, setPicked] = useState<Set<string> | null>(() => (startPicking ? new Set() : null));
  // The items of this overlay only (its own stack).
  const overlays = useOverlayStore(
    (s) => s.groups.find((g) => g.id === groupId)?.items ?? NO_ITEMS,
  );
  const { setVisible, move, removeItems } = useOverlayStore.getState();
  const images = useOverlayImageStore((s) => s.images);
  const list = [...overlays].reverse();
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const deletePicked = async () => {
    if (!picked?.size) return;
    const n = picked.size;
    if (
      await confirm(
        n === 1 ? t('Delete 1 item?') : t('Delete {n} items?', { n }),
        t('They are removed from this overlay.'),
        'Delete',
      )
    ) {
      removeItems([...picked]);
      setPicked(null);
      onDeleted?.();
    }
  };
  return (
    <View style={{ gap: spacing.sm }}>
      {overlays.length > 0 ? (
        <View style={styles.pickBar}>
          {picked ? (
            <>
              <Pressable
                onPress={() =>
                  setPicked(
                    picked.size === overlays.length
                      ? new Set()
                      : new Set(overlays.map((o) => o.id)),
                  )
                }
                hitSlop={8}
                accessibilityRole="button"
                testID="layers-select-all"
              >
                <Text style={styles.pickLink}>
                  {picked.size === overlays.length ? t('Select none') : t('Select all')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPicked(null)}
                hitSlop={8}
                accessibilityRole="button"
                testID="layers-select-cancel"
              >
                <Text style={[styles.pickLink, { fontWeight: '700' }]}>{t('Cancel')}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => setPicked(new Set())}
              hitSlop={8}
              accessibilityRole="button"
              testID="layers-select"
            >
              <Text style={styles.pickLink}>{t('Select')}</Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {list.map((o, i) => {
        const on = picked ? picked.has(o.id) : o.id === selected;
        const index = overlays.length - 1 - i;
        return (
          <Pressable
            key={o.id}
            onPress={() => (picked ? toggle(o.id) : onSelect(o.id))}
            style={[styles.layerRow, on && styles.layerRowOn]}
            accessibilityState={picked ? { checked: on } : { selected: on }}
            testID={`layer-${o.name}`}
          >
            {picked ? (
              <View style={[styles.check, on && styles.checkOn]}>
                {on ? <Ionicons name="checkmark" size={18} color="#000" /> : null}
              </View>
            ) : null}
            <View style={styles.layerThumb}>
              {images[o.id] ? (
                <Image
                  source={{ uri: images[o.id]!.uri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="contain"
                />
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.layerName} numberOfLines={1}>
                {o.name}
              </Text>
              <Text style={kitStyles.muted}>
                #{i + 1} · {KIND_LABELS[o.kind]}
                {o.locked ? t(' · locked') : ''}
              </Text>
            </View>
            {on && !picked ? (
              <>
                <IconBtn
                  icon="chevron-up"
                  label={t('Move up')}
                  onPress={() => move(o.id, 'up')}
                  disabled={index >= overlays.length - 1}
                  testID="ov-up"
                />
                <IconBtn
                  icon="chevron-down"
                  label={t('Move down')}
                  onPress={() => move(o.id, 'down')}
                  disabled={index <= 0}
                  testID="ov-down"
                />
              </>
            ) : null}
            {picked ? null : (
              <IconBtn
                icon={o.visible ? 'eye' : 'eye-off-outline'}
                label={o.visible ? `Hide ${o.name}` : `Show ${o.name}`}
                onPress={() => setVisible(o.id, !o.visible)}
                active={o.visible}
              />
            )}
          </Pressable>
        );
      })}
      {picked ? (
        <RedButton
          label={picked.size ? `Delete (${picked.size})` : t('Delete')}
          onPress={() => void deletePicked()}
          disabled={!picked.size}
          testID="layers-delete-selected"
        />
      ) : null}
    </View>
  );
}

function IconBtn({
  icon,
  label,
  onPress,
  disabled,
  active,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.iconBtn, disabled && { opacity: 0.3 }]}
      testID={testID}
    >
      <Ionicons name={icon} size={22} color={active ? colors.teal : '#fff'} />
    </Pressable>
  );
}

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });

const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  label: { color: colors.text, fontSize: 16 },
  teamCard: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  code: {
    minHeight: 240,
    color: '#E6EDF7',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    fontSize: 13,
    fontFamily: mono,
  },
  error: { color: '#fff', backgroundColor: colors.accent, padding: spacing.sm, borderRadius: 8 },
  vars: { backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12, padding: spacing.md, gap: 2 },
  varRow: { color: colors.textMuted, fontSize: 13 },
  varName: { color: colors.warn, fontWeight: '700', fontFamily: mono },
  anchors: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  anchor: {
    flexBasis: '30%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: spacing.md,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  anchorText: { color: '#fff', fontSize: 13 },
  layerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  layerRowOn: { borderColor: colors.teal },
  pickBar: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg },
  pickLink: { color: colors.teal, fontSize: 16 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  layerThumb: {
    width: 64,
    height: 36,
    borderRadius: 6,
    backgroundColor: '#1C1C1E',
    overflow: 'hidden',
  },
  layerName: { color: '#fff', fontSize: 16, fontWeight: '700' },
  iconBtn: { padding: 6 },
});
