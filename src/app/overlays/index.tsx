import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from '../../components/Glass';
import { Fab, kitStyles, RedButton } from '../../components/kit';
import { useOrientationLock } from '../../features/live/useOrientationLock';
import { AddOverlaySheet } from '../../features/overlays/AddOverlaySheet';
import { formatShort } from '../../features/platforms/components';
import { confirm } from '../../lib/confirm';
import { createGroup } from '../../overlay/defaults';
import { layerRect, type Orientation } from '../../overlay/geometry';
import type { Overlay, OverlayGroup } from '../../overlay/types';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import { useOverlayImageStore } from '../../store/overlayImageStore';
import { useOverlayStore } from '../../store/overlayStore';
import { colors, spacing } from '../../theme';
import { useT } from '../../i18n';

/**
 * The overlay library: a row of cards (top first) with Show / Hide, Import and "+". Each card is
 * one overlay, a group of items that goes on air as one; "+" starts a new overlay with its first
 * item and opens the editor, where Add puts more items in it. Select picks several cards to delete
 * at once.
 */
export default function OverlaysScreen() {
  const t = useT();
  const overlays = useOverlayStore((s) => s.groups);
  const addGroup = useOverlayStore((s) => s.addGroup);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  // Select mode: the ids of the ticked cards (null = normal mode).
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const win = useWindowDimensions();
  // Short screens (a phone held sideways) get a smaller header.
  const tight = win.height < 500 || win.width < 520;
  // Top-most first, numbered like layers.
  const list = [...overlays].reverse();

  const addAndEdit = (o: Overlay, openEdit?: boolean) => {
    const group = createGroup(o.name, [{ ...o, visible: true }]);
    addGroup(group);
    setAdding(false);
    router.push({
      pathname: '/overlays/[id]',
      params: openEdit ? { id: group.id, item: o.id, sheet: 'edit' } : { id: group.id, item: o.id },
    });
  };

  const side = { paddingLeft: insets.left + spacing.xl, paddingRight: insets.right + spacing.xl };
  const togglePick = (id: string) =>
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
        n === 1 ? t('Delete 1 overlay?') : t('Delete {n} overlays?', { n }),
        t('They are removed from the library with everything in them.'),
        'Delete',
      )
    ) {
      useOverlayStore.getState().removeGroups([...picked]);
      setPicked(null);
    }
  };

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.header,
          side,
          { paddingTop: insets.top + (tight ? spacing.xs : spacing.md) },
        ]}
      >
        <Text style={[styles.title, tight && styles.titleTight]} role="heading">
          {picked ? `${picked.size} selected` : t('Overlay')}
        </Text>
        <View style={[styles.headerRight, tight && { gap: spacing.lg }]}>
          {picked ? (
            <>
              <Pressable
                onPress={() =>
                  setPicked(
                    picked.size === overlays.length
                      ? new Set()
                      : new Set(overlays.map((g) => g.id)),
                  )
                }
                hitSlop={10}
                accessibilityRole="button"
                testID="overlays-select-all"
              >
                <Text style={styles.import}>
                  {picked.size === overlays.length ? t('Select none') : t('Select all')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPicked(null)}
                hitSlop={10}
                accessibilityRole="button"
                testID="overlays-select-cancel"
              >
                <Text style={[styles.import, { fontWeight: '700' }]}>{t('Cancel')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => setPicked(new Set())}
                hitSlop={10}
                accessibilityRole="button"
                testID="overlays-select"
              >
                <Text style={styles.import}>{t('Select')}</Text>
              </Pressable>
              {/* Same as "+"; dropped where the header has no room. */}
              {win.width >= 400 ? (
                <Pressable
                  onPress={() => setAdding(true)}
                  hitSlop={10}
                  accessibilityRole="button"
                  testID="overlays-import"
                >
                  <Text style={styles.import}>{t('Import')}</Text>
                </Pressable>
              ) : null}
            </>
          )}
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityRole="button"
            accessibilityLabel={t('Close')}
            testID="overlays-close"
          >
            <Glass interactive style={[styles.close, tight && styles.closeTight]}>
              <Ionicons name="close" size={tight ? 26 : 34} color="#fff" />
            </Glass>
          </Pressable>
        </View>
      </View>
      <Text
        style={[styles.note, side, tight && styles.noteTight]}
        numberOfLines={tight ? 2 : undefined}
      >
        {picked
          ? t('Tap overlays to select them, then Delete.')
          : orientation === 'portrait'
            ? t('Showing the portrait layout.')
            : t('Showing the landscape layout.')}
        {picked ? null : (
          <>
            {' '}
            {t(
              'Each overlay can hold several items (scoreboards, images, HTML...): tap it to add, move or resize them. Show puts the whole overlay on the stream.',
            )}
          </>
        )}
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
          <OverlayCard
            key={o.id}
            overlay={o}
            number={i + 1}
            orientation={orientation}
            width={tight ? 210 : 260}
            picked={picked ? picked.has(o.id) : null}
            onPick={togglePick}
          />
        ))}
        {list.length === 0 ? (
          <Text style={kitStyles.muted}>{t('No overlays yet. Tap + to add one.')}</Text>
        ) : null}
      </ScrollView>

      {picked ? (
        <View style={[styles.selectBar, side, { paddingBottom: insets.bottom + spacing.md }]}>
          <RedButton
            label={picked.size ? `Delete (${picked.size})` : t('Delete')}
            onPress={() => void deletePicked()}
            disabled={!picked.size}
            testID="overlays-delete-selected"
          />
        </View>
      ) : (
        <Fab round onPress={() => setAdding(true)} testID="overlays-add" />
      )}

      {adding ? (
        <AddOverlaySheet
          onClose={() => setAdding(false)}
          onAdd={(o, opts) => addAndEdit(o, opts?.openEdit)}
        />
      ) : null}
    </View>
  );
}

function OverlayCard({
  overlay,
  number,
  orientation,
  width,
  picked,
  onPick,
}: {
  overlay: OverlayGroup;
  number: number;
  orientation: Orientation;
  width: number;
  /** Select mode: whether this card is ticked; null outside select mode. */
  picked: boolean | null;
  onPick: (id: string) => void;
}) {
  const t = useT();
  const images = useOverlayImageStore((s) => s.images);
  const toggle = useOverlayStore((s) => s.toggleGroup);
  const portrait = orientation === 'portrait';
  const count = overlay.items.length;
  return (
    <View style={[styles.card, { width: portrait ? Math.min(200, width) : width }]}>
      <View style={styles.cardTop}>
        {picked !== null ? (
          <View style={styles.showPlaceholder} />
        ) : (
          <Pressable
            onPress={() => toggle(overlay.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: overlay.visible }}
            accessibilityLabel={`${overlay.visible ? 'Hide' : 'Show'} ${overlay.name}`}
            style={[styles.show, overlay.visible && styles.showOn]}
            testID={`overlay-show-${overlay.name}`}
          >
            <Text style={[styles.showText, overlay.visible && { color: '#000' }]}>
              {overlay.visible ? t('Hide') : t('Show')}
            </Text>
          </Pressable>
        )}
      </View>
      <Pressable
        onPress={() =>
          picked !== null
            ? onPick(overlay.id)
            : router.push({ pathname: '/overlays/[id]', params: { id: overlay.id } })
        }
        accessibilityLabel={picked !== null ? `Select ${overlay.name}` : `Edit ${overlay.name}`}
        accessibilityState={picked !== null ? { checked: picked } : undefined}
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
          {overlay.items
            .filter((o) => o.visible)
            .map((o) => {
              const image = images[o.id];
              if (!image) return null;
              const rect = layerRect(o.layout, image, orientation);
              return (
                <Image
                  key={o.id}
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
              );
            })}
          <View style={styles.shade} />
          {picked !== null ? (
            <View
              style={[styles.check, picked && styles.checkOn]}
              testID={`overlay-pick-${overlay.name}`}
            >
              {picked ? <Ionicons name="checkmark" size={20} color="#000" /> : null}
            </View>
          ) : null}
          <Text style={styles.cardName} numberOfLines={1}>
            {overlay.name}
          </Text>
        </View>
        <Text style={styles.cardDate}>
          {formatShort(overlay.updatedAt)} · {count} {count === 1 ? 'item' : 'items'}
        </Text>
        <Text style={styles.cardNum}>#{number}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 40, fontWeight: '800', flexShrink: 1 },
  titleTight: { fontSize: 28 },
  closeTight: { width: 44, height: 44, borderRadius: 14 },
  noteTight: { marginTop: spacing.xs, fontSize: 13 },
  showPlaceholder: { height: 44 },
  check: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  selectBar: { paddingTop: spacing.sm, alignItems: 'center' },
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
  card: { gap: 6 },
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
});
