import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassIcon, GlassPill, type IconName } from '../../components/kit';
import { Button, Field } from '../../components/ui';
import { EditorCanvas } from '../../features/editor/EditorCanvas';
import {
  HtmlSizeFields,
  LayerList,
  OverlayContentFields,
  PositionFields,
  ZoomFields,
} from '../../features/editor/OverlayPanel';
import { useOrientationLock } from '../../features/live/useOrientationLock';
import { AddOverlaySheet } from '../../features/overlays/AddOverlaySheet';
import { GlassSheet } from '../../features/platforms/components';
import { confirm } from '../../lib/confirm';
import { estimatedSize, FRAME, layerRect } from '../../overlay/geometry';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import { useOverlayImageStore } from '../../store/overlayImageStore';
import { useOverlayGroup, useOverlayStore } from '../../store/overlayStore';
import { colors, spacing } from '../../theme';
import { useT } from '../../i18n';

type Sheet = 'edit' | 'layers' | 'pick' | 'zoom' | 'position' | 'size' | 'add' | 'group' | null;
/** `item` param value for "nothing selected" (a tap on empty canvas). */
const NONE = 'none';

const TOP_BAR = 64;
const TOOLBAR = 92;

/**
 * Full-screen editor for one overlay (a group of items shown live as one): the frame as a grid
 * canvas with every item of the overlay, the selected item framed with a lock badge and a resize
 * handle, and a toolbar for that item along the bottom. Add puts a new item into this overlay;
 * tap the title to rename or delete the whole overlay. Changes are saved as you go.
 */
export default function OverlayEditorScreen() {
  const t = useT();
  const {
    id,
    item: itemParam,
    sheet: initialSheet,
  } = useLocalSearchParams<{ id: string; item?: string; sheet?: string }>();
  const group = useOverlayGroup(id);
  const { setLayout, update, setVisible, remove, duplicate, addItem } = useOverlayStore.getState();
  const images = useOverlayImageStore((s) => s.images);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  // A phone held sideways: slim bars so the canvas gets the room. Narrow: icon-only top buttons.
  const tight = win.height < 500;
  const narrow = win.width < 560;
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState<Sheet>(
    initialSheet === 'edit' ? 'edit' : initialSheet === 'add' ? 'add' : null,
  );

  if (!group) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.missing}>{t('This overlay no longer exists.')}</Text>
        <GlassPill label={t('Back')} onPress={() => router.back()} />
      </View>
    );
  }

  const items = group.items;
  // The selected item: the one in the URL, else the top-most (none after a tap on empty canvas).
  const overlay =
    itemParam === NONE
      ? undefined
      : (items.find((o) => o.id === itemParam) ?? items[items.length - 1]);
  const frame = FRAME[orientation];
  const aspect = frame.w / frame.h;
  const pad = tight ? 18 : 28; // room for the lock badge and resize handle at the edges
  const fitW = Math.max(0, Math.min(area.w - pad * 2, (area.h - pad * 2) * aspect));
  const canvasW = Math.floor(fitW);
  const canvasH = Math.floor(fitW / aspect);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/overlays'));
  const select = (next: string | null) => router.setParams({ item: next ?? NONE });
  const deselect = () => {
    if (overlay) select(null);
  };

  const topBar = (
    <View
      style={[
        styles.top,
        tight && styles.topTight,
        {
          paddingTop: insets.top + (tight ? 4 : spacing.sm),
          paddingLeft: insets.left + spacing.lg,
          paddingRight: insets.right + spacing.lg,
        },
      ]}
    >
      <GlassIcon icon="close" label={t('Close editor')} onPress={close} testID="editor-close" />
      <Pressable
        onPress={() => setSheet('group')}
        accessibilityRole="button"
        accessibilityLabel={t('Rename or delete {name}', { name: group.name })}
        style={styles.titleBtn}
        testID="editor-title"
      >
        <Text style={styles.title} numberOfLines={1}>
          {group.name}
        </Text>
        <Ionicons name="pencil" size={14} color={colors.textMuted} />
      </Pressable>
      <View style={styles.topRight}>
        <GlassPill
          label={t('Add')}
          icon="add"
          iconOnly={narrow}
          onPress={() => setSheet('add')}
          testID="editor-add"
        />
        <GlassPill
          label={t('Layer')}
          icon="layers-outline"
          iconOnly={narrow}
          onPress={() => setSheet(sheet === 'layers' ? null : 'layers')}
          testID="editor-layers"
        />
        <GlassPill label={t('Save')} strong onPress={close} testID="editor-save" />
      </View>
    </View>
  );

  const canvas = (
    <View
      style={styles.area}
      onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {/* Behind the canvas (a sibling, so taps on items never reach it): tap outside deselects. */}
      <Pressable
        onPress={deselect}
        style={StyleSheet.absoluteFill}
        accessibilityLabel={t('Deselect')}
        testID="editor-area-bg"
      />
      {canvasW > 0 ? (
        <EditorCanvas
          overlays={items}
          images={images}
          orientation={orientation}
          selected={overlay?.id ?? null}
          onSelect={select}
          onDeselect={deselect}
          setLayout={setLayout}
          onToggleLock={(lid) => {
            const o = items.find((x) => x.id === lid);
            if (o) update(lid, { locked: !o.locked });
          }}
          width={canvasW}
          height={canvasH}
        />
      ) : null}
      {items.length === 0 ? (
        <Text style={styles.empty} pointerEvents="none">
          {t(
            'This overlay is empty. Tap Add to put a scoreboard, image, HTML, banner or ticker in it. Everything in it goes on air together.',
          )}
        </Text>
      ) : null}
    </View>
  );

  const groupSheets = (
    <>
      {sheet === 'group' ? (
        <GlassSheet
          title={t('Overlay')}
          onClose={() => setSheet(null)}
          maxHeight="60%"
          testID="sheet-group"
        >
          <GroupFields groupId={group.id} name={group.name} onDeleted={close} />
        </GlassSheet>
      ) : null}
      {sheet === 'add' ? (
        <AddOverlaySheet
          onClose={() => setSheet(null)}
          onAdd={(o, opts) => {
            // Into this overlay, so several things are laid out and shown together.
            addItem(group.id, { ...o, visible: true });
            setSheet(opts?.openEdit ? 'edit' : null);
            select(o.id);
          }}
        />
      ) : null}
      {sheet === 'layers' || sheet === 'pick' ? (
        <GlassSheet title={t('Layers')} onClose={() => setSheet(null)} testID="sheet-layers">
          <LayerList
            groupId={group.id}
            selected={overlay?.id ?? null}
            onSelect={select}
            onDeleted={() => select(null)}
            startPicking={sheet === 'pick'}
          />
        </GlassSheet>
      ) : null}
    </>
  );

  if (!overlay) {
    return (
      <View style={styles.root}>
        {topBar}
        {canvas}
        <View
          style={[
            styles.toolbarWrap,
            tight && styles.toolbarTight,
            { paddingBottom: insets.bottom + spacing.xs },
          ]}
        >
          <View
            style={[
              styles.toolbar,
              styles.toolbarRow,
              { paddingLeft: insets.left + spacing.lg, paddingRight: insets.right + spacing.lg },
            ]}
          >
            <Tool
              icon="add-circle-outline"
              label={t('Add')}
              onPress={() => setSheet('add')}
              small={tight}
            />
            <Tool
              icon="pencil"
              label={t('Rename')}
              onPress={() => setSheet('group')}
              small={tight}
            />
            {items.length > 0 ? (
              <Tool
                icon="checkmark-circle-outline"
                label={t('Select')}
                onPress={() => setSheet('pick')}
                testID="tool-select"
                small={tight}
              />
            ) : null}
            <View style={styles.sep} />
            <Tool
              icon="checkmark"
              label={t('Done')}
              onPress={close}
              done
              testID="editor-done"
              small={tight}
            />
          </View>
        </View>
        {groupSheets}
      </View>
    );
  }

  const image = images[overlay.id];
  const rect = layerRect(overlay.layout, image ?? estimatedSize(overlay), orientation);
  const pxW = Math.round(rect.w * frame.w);
  const pxH = Math.round(rect.h * frame.h);

  const fullScreen = () => {
    const natural = image ?? estimatedSize(overlay);
    if (overlay.kind === 'ticker') {
      setLayout(overlay.id, { x: 0, widthFrac: 1 });
      return;
    }
    const scale = Math.min(frame.w / natural.w, frame.h / natural.h);
    const w = (natural.w * scale) / frame.w;
    const h = (natural.h * scale) / frame.h;
    setLayout(overlay.id, { scale, x: (1 - w) / 2, y: (1 - h) / 2 });
  };

  const onDelete = async () => {
    if (
      await confirm(
        t('Delete item?'),
        t('"{name}" is removed from the overlay "{name2}".', {
          name: overlay.name,
          name2: group.name,
        }),
        'Delete',
      )
    ) {
      remove(overlay.id);
      select(null);
    }
  };

  type ToolDef = {
    icon: IconName;
    label: string;
    onPress: () => void;
    testID?: string;
    on?: boolean;
  };
  const resizeTool: ToolDef = {
    icon: 'resize-outline',
    label: t('Resize ({w} x {h})', { w: pxW, h: pxH }),
    onPress: () => setSheet(overlay.kind === 'html' || overlay.kind === 'web' ? 'size' : 'zoom'),
    testID: 'tool-resize',
  };
  const lockTool: ToolDef = {
    icon: overlay.locked ? 'lock-closed-outline' : 'lock-open-outline',
    label: overlay.locked ? t('Lock: ON') : t('Lock: OFF'),
    onPress: () => update(overlay.id, { locked: !overlay.locked }),
    testID: 'ov-lock',
    on: overlay.locked,
  };
  const deleteTool: ToolDef = {
    icon: 'trash-outline',
    label: t('Delete'),
    onPress: () => void onDelete(),
    testID: 'ov-delete',
  };
  // The scoreboard's toolbar is short: its look lives on the Scoreboard Setting screen.
  const scoreboardTools: ToolDef[] = [
    {
      icon: 'settings-outline',
      label: t('Config'),
      onPress: () => router.push({ pathname: '/scoreboard/[id]', params: { id: overlay.id } }),
      testID: 'tool-config',
    },
    resizeTool,
    lockTool,
    deleteTool,
  ];
  const tools: ToolDef[] =
    overlay.kind === 'scoreboard'
      ? scoreboardTools
      : [
          {
            icon:
              overlay.kind === 'html'
                ? 'code-slash'
                : overlay.kind === 'web'
                  ? 'globe-outline'
                  : 'create-outline',
            label:
              overlay.kind === 'html'
                ? t('Edit HTML')
                : overlay.kind === 'web'
                  ? t('Edit URL')
                  : t('Edit'),
            onPress: () => setSheet('edit'),
            testID: 'tool-edit',
          },
          {
            icon: 'expand-outline',
            label: t('Full Screen'),
            onPress: fullScreen,
            testID: 'tool-fullscreen',
          },
          {
            icon: 'search-outline',
            label: t('Zoom'),
            onPress: () => setSheet('zoom'),
            testID: 'tool-zoom',
          },
          {
            icon: 'grid-outline',
            label: t('Position'),
            onPress: () => setSheet('position'),
            testID: 'tool-position',
          },
          resizeTool,
          {
            icon: overlay.visible ? 'eye' : 'eye-off-outline',
            label: overlay.visible ? t('Show: ON') : t('Show: OFF'),
            onPress: () => setVisible(overlay.id, !overlay.visible),
            testID: 'ov-visible',
            on: overlay.visible,
          },
          lockTool,
          {
            icon: 'copy-outline',
            label: t('Duplicate'),
            onPress: () => {
              const copy = duplicate(overlay.id);
              if (copy) select(copy);
            },
            testID: 'tool-duplicate',
          },
          deleteTool,
        ];

  return (
    <View style={styles.root}>
      {topBar}
      {canvas}

      {/* Toolbar */}
      <View
        style={[
          styles.toolbarWrap,
          tight && styles.toolbarTight,
          { paddingBottom: insets.bottom + spacing.xs },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.toolbar,
            { paddingLeft: insets.left + spacing.lg, paddingRight: insets.right + spacing.lg },
          ]}
        >
          {tools.map((tool) => (
            <Tool key={tool.label} {...tool} small={tight} />
          ))}
          <Tool
            icon="checkmark-circle-outline"
            label={t('Select')}
            onPress={() => setSheet('pick')}
            testID="tool-select"
            small={tight}
          />
          <View style={styles.sep} />
          <Tool
            icon="checkmark"
            label={t('Done')}
            onPress={close}
            done
            testID="editor-done"
            small={tight}
          />
        </ScrollView>
      </View>

      {sheet === 'edit' ? (
        <GlassSheet
          title={overlay.name}
          onClose={() => setSheet(null)}
          maxHeight="82%"
          testID="sheet-edit"
        >
          <OverlayContentFields overlay={overlay} />
        </GlassSheet>
      ) : null}
      {groupSheets}
      {sheet === 'zoom' ? (
        <GlassSheet title={t('Zoom')} onClose={() => setSheet(null)} maxHeight="40%">
          <ZoomFields overlay={overlay} />
        </GlassSheet>
      ) : null}
      {sheet === 'position' ? (
        <GlassSheet title={t('Position')} onClose={() => setSheet(null)} maxHeight="50%">
          <PositionFields overlay={overlay} image={image} orientation={orientation} />
        </GlassSheet>
      ) : null}
      {sheet === 'size' && (overlay.kind === 'html' || overlay.kind === 'web') ? (
        <GlassSheet
          title={t('Resize')}
          onClose={() => setSheet(null)}
          maxHeight="50%"
          testID="sheet-size"
        >
          <HtmlSizeFields overlay={overlay} />
          <ZoomFields overlay={overlay} />
        </GlassSheet>
      ) : null}
    </View>
  );
}

/** The title's sheet: rename the overlay, copy it, or delete it with everything in it. */
function GroupFields({
  groupId,
  name,
  onDeleted,
}: {
  groupId: string;
  name: string;
  onDeleted: () => void;
}) {
  const t = useT();
  const { renameGroup, duplicateGroup, removeGroup } = useOverlayStore.getState();
  const [draft, setDraft] = useState(name);
  const commit = () => {
    const next = draft.trim();
    if (next && next !== name) renameGroup(groupId, next);
    else setDraft(name);
  };
  return (
    <View style={{ gap: spacing.md }}>
      <Field
        label={t('Name (shown on the live screen button)')}
        value={draft}
        onChangeText={setDraft}
        onBlur={commit}
        onSubmitEditing={commit}
        returnKeyType="done"
        maxLength={40}
        testID="group-name"
      />
      <View style={styles.groupActions}>
        <Button
          label={t('Duplicate overlay')}
          size="sm"
          onPress={() => {
            const copy = duplicateGroup(groupId);
            if (copy) router.setParams({ id: copy, item: undefined });
          }}
          testID="group-duplicate"
        />
        <Button
          label={t('Delete overlay')}
          size="sm"
          variant="danger"
          onPress={async () => {
            if (
              await confirm(
                t('Delete overlay?'),
                t('"{name}" and everything in it are removed from the library.', { name }),
                'Delete',
              )
            ) {
              removeGroup(groupId);
              onDeleted();
            }
          }}
          testID="group-delete"
        />
      </View>
    </View>
  );
}

function Tool({
  icon,
  label,
  onPress,
  on,
  done,
  small,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  on?: boolean;
  done?: boolean;
  /** Short screens: smaller icon and label. */
  small?: boolean;
  testID?: string;
}) {
  const color = done ? colors.teal : on ? colors.teal : '#fff';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on !== undefined ? { selected: on } : undefined}
      testID={testID}
      style={({ pressed }) => [
        styles.tool,
        small && styles.toolSmall,
        pressed && { opacity: 0.55 },
      ]}
    >
      <Ionicons name={icon} size={small ? 22 : 30} color={color} />
      <Text style={[styles.toolLabel, small && styles.toolLabelSmall, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  missing: { color: colors.textMuted, fontSize: 16 },
  top: {
    minHeight: TOP_BAR,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  titleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  title: { flexShrink: 1, color: colors.textMuted, fontSize: 15, textAlign: 'center' },
  empty: {
    position: 'absolute',
    maxWidth: 420,
    color: colors.textMuted,
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  toolbarRow: { flexDirection: 'row' },
  groupActions: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  topRight: { flexDirection: 'row', gap: spacing.md },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  toolbarWrap: { minHeight: TOOLBAR },
  toolbar: { alignItems: 'center', gap: spacing.xs },
  tool: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  toolLabel: { fontSize: 14 },
  toolSmall: { gap: 2, paddingVertical: 4, paddingHorizontal: spacing.sm },
  toolLabelSmall: { fontSize: 11 },
  topTight: { minHeight: 48 },
  toolbarTight: { minHeight: 56 },
  sep: { width: 1, height: 40, backgroundColor: '#3A3A3C', marginHorizontal: spacing.sm },
});
