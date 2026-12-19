import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassIcon, GlassPill, type IconName } from '../../components/kit';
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
import { useOverlay, useOverlayStore } from '../../store/overlayStore';
import { colors, spacing } from '../../theme';

type Sheet = 'edit' | 'layers' | 'zoom' | 'position' | 'size' | 'add' | null;

const TOP_BAR = 64;
const TOOLBAR = 92;

/**
 * Full-screen overlay editor: the frame as a grid canvas, the selected overlay framed in a
 * colour-wheel border with a lock badge and a resize handle, and a toolbar along the bottom.
 * Changes are saved as you go; Save / Done just close the editor.
 */
export default function OverlayEditorScreen() {
  const { id, sheet: initialSheet } = useLocalSearchParams<{ id: string; sheet?: string }>();
  const overlay = useOverlay(id);
  const overlays = useOverlayStore((s) => s.overlays);
  const { setLayout, update, setVisible, remove, duplicate, add } = useOverlayStore.getState();
  const images = useOverlayImageStore((s) => s.images);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState<Sheet>(initialSheet === 'edit' ? 'edit' : null);

  if (!overlay) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.missing}>This overlay no longer exists.</Text>
        <GlassPill label="Back" onPress={() => router.back()} />
      </View>
    );
  }

  const image = images[overlay.id];
  const rect = layerRect(overlay.layout, image ?? estimatedSize(overlay), orientation);
  const frame = FRAME[orientation];
  const pxW = Math.round(rect.w * frame.w);
  const pxH = Math.round(rect.h * frame.h);
  const aspect = frame.w / frame.h;
  const pad = 28; // room for the lock badge and resize handle at the edges
  const fitW = Math.max(0, Math.min(area.w - pad * 2, (area.h - pad * 2) * aspect));
  const canvasW = Math.floor(fitW);
  const canvasH = Math.floor(fitW / aspect);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/overlays'));
  const select = (next: string) => {
    if (next !== overlay.id) router.setParams({ id: next });
  };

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
      await confirm('Delete overlay?', `"${overlay.name}" is removed from the library.`, 'Delete')
    ) {
      remove(overlay.id);
      close();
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
    label: `Resize (${pxW} x ${pxH})`,
    onPress: () => setSheet(overlay.kind === 'html' || overlay.kind === 'web' ? 'size' : 'zoom'),
    testID: 'tool-resize',
  };
  const lockTool: ToolDef = {
    icon: overlay.locked ? 'lock-closed-outline' : 'lock-open-outline',
    label: `Lock: ${overlay.locked ? 'ON' : 'OFF'}`,
    onPress: () => update(overlay.id, { locked: !overlay.locked }),
    testID: 'ov-lock',
    on: overlay.locked,
  };
  const deleteTool: ToolDef = {
    icon: 'trash-outline',
    label: 'Delete',
    onPress: () => void onDelete(),
    testID: 'ov-delete',
  };
  // The scoreboard's toolbar is short: its look lives on the Scoreboard Setting screen.
  const scoreboardTools: ToolDef[] = [
    {
      icon: 'settings-outline',
      label: 'Config',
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
              overlay.kind === 'html' ? 'Edit HTML' : overlay.kind === 'web' ? 'Edit URL' : 'Edit',
            onPress: () => setSheet('edit'),
            testID: 'tool-edit',
          },
          {
            icon: 'expand-outline',
            label: 'Full Screen',
            onPress: fullScreen,
            testID: 'tool-fullscreen',
          },
          {
            icon: 'search-outline',
            label: 'Zoom',
            onPress: () => setSheet('zoom'),
            testID: 'tool-zoom',
          },
          {
            icon: 'grid-outline',
            label: 'Position',
            onPress: () => setSheet('position'),
            testID: 'tool-position',
          },
          resizeTool,
          {
            icon: overlay.visible ? 'eye' : 'eye-off-outline',
            label: `Show: ${overlay.visible ? 'ON' : 'OFF'}`,
            onPress: () => setVisible(overlay.id, !overlay.visible),
            testID: 'ov-visible',
            on: overlay.visible,
          },
          lockTool,
          {
            icon: 'copy-outline',
            label: 'Duplicate',
            onPress: () => {
              const copy = duplicate(overlay.id);
              if (copy) router.setParams({ id: copy });
            },
            testID: 'tool-duplicate',
          },
          deleteTool,
        ];

  return (
    <View style={styles.root}>
      {/* Top bar */}
      <View
        style={[
          styles.top,
          {
            paddingTop: insets.top + spacing.sm,
            paddingLeft: insets.left + spacing.lg,
            paddingRight: insets.right + spacing.lg,
          },
        ]}
      >
        <GlassIcon icon="close" label="Close editor" onPress={close} testID="editor-close" />
        <Text style={styles.title} numberOfLines={1}>
          {overlay.name}
        </Text>
        <View style={styles.topRight}>
          <GlassPill label="Add" icon="add" onPress={() => setSheet('add')} testID="editor-add" />
          <GlassPill
            label="Layer"
            icon="layers-outline"
            onPress={() => setSheet(sheet === 'layers' ? null : 'layers')}
            testID="editor-layers"
          />
          <GlassPill label="Save" strong onPress={close} testID="editor-save" />
        </View>
      </View>

      {/* Canvas */}
      <View
        style={styles.area}
        onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {canvasW > 0 ? (
          <EditorCanvas
            overlays={overlays}
            images={images}
            orientation={orientation}
            selected={overlay.id}
            onSelect={select}
            setLayout={setLayout}
            onToggleLock={(lid) => {
              const o = useOverlayStore.getState().overlays.find((x) => x.id === lid);
              if (o) update(lid, { locked: !o.locked });
            }}
            width={canvasW}
            height={canvasH}
          />
        ) : null}
      </View>

      {/* Toolbar */}
      <View style={[styles.toolbarWrap, { paddingBottom: insets.bottom + spacing.xs }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.toolbar,
            { paddingLeft: insets.left + spacing.lg, paddingRight: insets.right + spacing.lg },
          ]}
        >
          {tools.map((t) => (
            <Tool key={t.label} {...t} />
          ))}
          <View style={styles.sep} />
          <Tool icon="checkmark" label="Done" onPress={close} done testID="editor-done" />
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
      {sheet === 'add' ? (
        <AddOverlaySheet
          onClose={() => setSheet(null)}
          onAdd={(o, opts) => {
            // Added on top of this canvas, so several things can be laid out together.
            add({ ...o, visible: true });
            setSheet(opts?.openEdit ? 'edit' : null);
            router.setParams({ id: o.id });
          }}
        />
      ) : null}
      {sheet === 'layers' ? (
        <GlassSheet title="Layers" onClose={() => setSheet(null)} testID="sheet-layers">
          <LayerList selected={overlay.id} onSelect={select} />
        </GlassSheet>
      ) : null}
      {sheet === 'zoom' ? (
        <GlassSheet title="Zoom" onClose={() => setSheet(null)} maxHeight="40%">
          <ZoomFields overlay={overlay} />
        </GlassSheet>
      ) : null}
      {sheet === 'position' ? (
        <GlassSheet title="Position" onClose={() => setSheet(null)} maxHeight="50%">
          <PositionFields overlay={overlay} image={image} orientation={orientation} />
        </GlassSheet>
      ) : null}
      {sheet === 'size' && (overlay.kind === 'html' || overlay.kind === 'web') ? (
        <GlassSheet
          title="Resize"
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

function Tool({
  icon,
  label,
  onPress,
  on,
  done,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  on?: boolean;
  done?: boolean;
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
      style={({ pressed }) => [styles.tool, pressed && { opacity: 0.55 }]}
    >
      <Ionicons name={icon} size={30} color={color} />
      <Text style={[styles.toolLabel, { color }]} numberOfLines={1}>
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
  title: { flex: 1, color: colors.textMuted, fontSize: 15, textAlign: 'center' },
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
  sep: { width: 1, height: 40, backgroundColor: '#3A3A3C', marginHorizontal: spacing.sm },
});
