import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '../../components/Glass';
import { safePickImage } from '../../components/ImageRow';
import { Fab, kitStyles } from '../../components/kit';
import { useOrientationLock } from '../../features/live/useOrientationLock';
import { formatShort, GlassSheet } from '../../features/platforms/components';
import { createHtml, createImage, createOverlay } from '../../overlay/defaults';
import { estimatedSize, layerRect, type Orientation } from '../../overlay/geometry';
import { HTML_TEMPLATES } from '../../overlay/html/templates';
import type { Overlay } from '../../overlay/types';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import { useOverlayImageStore } from '../../store/overlayImageStore';
import { useOverlayStore } from '../../store/overlayStore';
import { colors, radius, spacing } from '../../theme';

/** The overlay library: a row of cards (top layer first) with Show / Hide, Import and "+". */
export default function OverlaysScreen() {
  const overlays = useOverlayStore((s) => s.overlays);
  const add = useOverlayStore((s) => s.add);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  // Top-most first, numbered like layers.
  const list = [...overlays].reverse();

  const addAndEdit = (o: Overlay) => {
    add(o);
    setAdding(false);
    router.push({ pathname: '/overlays/[id]', params: { id: o.id } });
  };

  const importImage = async () => {
    const img = await safePickImage({ maxSize: 1920, format: 'png' });
    if (img) addAndEdit(createImage(img, 'Image'));
  };

  const side = { paddingLeft: insets.left + spacing.xl, paddingRight: insets.right + spacing.xl };

  return (
    <View style={styles.root}>
      <View style={[styles.header, side, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.title} role="heading">
          Overlay
        </Text>
        <View style={styles.headerRight}>
          <Pressable
            onPress={() => void importImage()}
            hitSlop={10}
            accessibilityRole="button"
            testID="overlays-import"
          >
            <Text style={styles.import}>Import</Text>
          </Pressable>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityRole="button"
            accessibilityLabel="Close"
            testID="overlays-close"
          >
            <Glass interactive style={styles.close}>
              <Ionicons name="close" size={34} color="#fff" />
            </Glass>
          </Pressable>
        </View>
      </View>
      <Text style={[styles.note, side]}>
        Showing the {orientation} layout. Tap an overlay to move, resize or edit it; Show puts it on
        the stream. The stream orientation is set in Stream setup.
      </Text>

      <ScrollView
        horizontal
        style={styles.flex}
        contentContainerStyle={[
          styles.cards,
          { paddingLeft: insets.left + spacing.xl, paddingRight: insets.right + 120 },
        ]}
        showsHorizontalScrollIndicator={false}
      >
        {list.map((o, i) => (
          <OverlayCard key={o.id} overlay={o} number={i + 1} orientation={orientation} />
        ))}
        {list.length === 0 ? (
          <Text style={kitStyles.muted}>No overlays yet. Tap + to add one.</Text>
        ) : null}
      </ScrollView>

      <Fab round onPress={() => setAdding(true)} testID="overlays-add" />

      {adding ? (
        <GlassSheet title="Add overlay" onClose={() => setAdding(false)} maxHeight="85%">
          <Text style={styles.group}>HTML · your own design with live score and clock</Text>
          <View style={styles.choices}>
            {HTML_TEMPLATES.map((t) => (
              <Choice
                key={t.id}
                icon="code-slash"
                title={t.name}
                hint={t.description}
                onPress={() => addAndEdit(createHtml(t))}
                testID={`add-html-${t.id}`}
              />
            ))}
          </View>
          <Text style={styles.group}>Built in</Text>
          <View style={styles.choices}>
            <Choice
              icon="football-outline"
              title="Scoreboard"
              hint="Teams, score and clock"
              onPress={() => addAndEdit(createOverlay('scoreboard'))}
              testID="add-scoreboard"
            />
            <Choice
              icon="image-outline"
              title="Image"
              hint="Logo, lineup, poster"
              onPress={() => void importImage()}
              testID="add-image"
            />
            <Choice
              icon="reorder-two-outline"
              title="Banner"
              hint="Title and subtitle"
              onPress={() => addAndEdit(createOverlay('banner'))}
              testID="add-banner"
            />
            <Choice
              icon="text-outline"
              title="Ticker"
              hint="Scrolling text"
              onPress={() => addAndEdit(createOverlay('ticker'))}
              testID="add-ticker"
            />
          </View>
        </GlassSheet>
      ) : null}
    </View>
  );
}

function OverlayCard({
  overlay,
  number,
  orientation,
}: {
  overlay: Overlay;
  number: number;
  orientation: Orientation;
}) {
  const image = useOverlayImageStore((s) => s.images[overlay.id]);
  const toggle = useOverlayStore((s) => s.toggle);
  const rect = layerRect(overlay.layout, image ?? estimatedSize(overlay), orientation);
  const portrait = orientation === 'portrait';
  return (
    <View style={[styles.card, portrait && { width: 200 }]}>
      <View style={styles.cardTop}>
        <Pressable
          onPress={() => toggle(overlay.id)}
          accessibilityRole="button"
          accessibilityState={{ selected: overlay.visible }}
          accessibilityLabel={`${overlay.visible ? 'Hide' : 'Show'} ${overlay.name}`}
          style={[styles.show, overlay.visible && styles.showOn]}
          testID={`overlay-show-${overlay.name}`}
        >
          <Text style={[styles.showText, overlay.visible && { color: '#000' }]}>
            {overlay.visible ? 'Hide' : 'Show'}
          </Text>
        </Pressable>
      </View>
      <Pressable
        onPress={() => router.push({ pathname: '/overlays/[id]', params: { id: overlay.id } })}
        accessibilityLabel={`Edit ${overlay.name}`}
        testID={`overlay-edit-${overlay.name}`}
        style={({ pressed }) => pressed && { opacity: 0.8 }}
      >
        <View
          style={[
            styles.frame,
            { aspectRatio: portrait ? 9 / 16 : 16 / 9 },
            overlay.visible && styles.frameOn,
          ]}
        >
          {image ? (
            <Image
              source={{ uri: image.uri }}
              resizeMode="stretch"
              style={{
                position: 'absolute',
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${Math.min(rect.w, 1) * 100}%`,
                height: `${Math.min(rect.h, 1) * 100}%`,
              }}
            />
          ) : null}
          <View style={styles.shade} />
          <Text style={styles.cardName} numberOfLines={1}>
            {overlay.name}
          </Text>
        </View>
        <Text style={styles.cardDate}>{formatShort(overlay.updatedAt)}</Text>
        <Text style={styles.cardNum}>#{number}</Text>
      </Pressable>
    </View>
  );
}

function Choice({
  icon,
  title,
  hint,
  onPress,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        pressed && { backgroundColor: 'rgba(255,255,255,0.14)' },
      ]}
      testID={testID}
    >
      <Ionicons name={icon} size={26} color="#fff" />
      <View style={{ flex: 1 }}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.choiceHint} numberOfLines={2}>
          {hint}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 40, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  import: { color: colors.text, fontSize: 19 },
  close: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { color: colors.textMuted, fontSize: 15, marginTop: spacing.lg },
  cards: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg },
  card: { width: 260, gap: 6 },
  cardTop: { alignItems: 'flex-end', marginBottom: spacing.sm },
  show: {
    minWidth: 104,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3A3A3C',
    alignItems: 'center',
  },
  showOn: { backgroundColor: '#fff', borderColor: '#fff' },
  showText: { color: colors.textMuted, fontSize: 16, fontWeight: '600' },
  frame: {
    width: '100%',
    backgroundColor: '#0E0E10',
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1F1F1F',
    justifyContent: 'flex-end',
  },
  frameOn: { borderColor: colors.teal },
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '45%',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  cardName: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
    paddingHorizontal: spacing.sm,
    paddingBottom: 4,
  },
  cardDate: { color: colors.text, fontSize: 16, marginTop: spacing.xs },
  cardNum: { color: colors.text, fontSize: 18, fontWeight: '800' },
  group: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '700' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    flexGrow: 1,
    flexBasis: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 64,
  },
  choiceTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  choiceHint: { color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 },
});
