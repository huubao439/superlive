import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Card, Segmented } from '../components/ui';
import { EditorCanvas } from '../features/editor/EditorCanvas';
import { LayerPanel } from '../features/editor/LayerPanel';
import { PresetBar } from '../features/editor/PresetBar';
import { LAYER_IDS, LAYER_LABELS, type LayerId } from '../overlay/types';
import { useLiveSettingsStore } from '../store/liveSettingsStore';
import { useOverlayImageStore } from '../store/overlayImageStore';
import { useActivePreset, usePresetStore } from '../store/presetStore';
import { colors, spacing } from '../theme';

export default function OverlayEditorScreen() {
  const preset = useActivePreset();
  const images = useOverlayImageStore((s) => s.images);
  const orientation = useLiveSettingsStore((s) => s.orientation);
  const setOrientation = useLiveSettingsStore((s) => s.setOrientation);
  const setLayout = usePresetStore((s) => s.setLayout);
  const [selected, setSelected] = useState<LayerId>('scoreboard');
  const { width } = useWindowDimensions();
  const wide = width >= 1000;

  // Layers top-most first, like a layer list in a design tool.
  const layerList = [...LAYER_IDS].reverse();

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <PresetBar />
      <View style={[styles.main, wide && styles.mainWide]}>
        <View style={[styles.left, wide && { flex: 3 }]}>
          <EditorCanvas
            preset={preset}
            images={images}
            orientation={orientation}
            selected={selected}
            onSelect={setSelected}
            setLayout={setLayout}
          />
          <Segmented
            options={[
              { value: 'landscape', label: 'Landscape 16:9' },
              { value: 'portrait', label: 'Portrait 9:16' },
            ]}
            value={orientation}
            onChange={setOrientation}
          />
          <View style={styles.layers}>
            {layerList.map((id) => {
              const visible = preset.layout[id].visible;
              return (
                <View key={id} style={[styles.layerRow, selected === id && styles.layerRowActive]}>
                  <Pressable
                    style={styles.layerName}
                    onPress={() => setSelected(id)}
                    testID={`layer-select-${id}`}
                  >
                    <Text style={styles.layerText}>{LAYER_LABELS[id]}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.eye, visible && styles.eyeOn]}
                    onPress={() => setLayout(id, { visible: !visible })}
                    accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${LAYER_LABELS[id]}`}
                    testID={`layer-toggle-${id}`}
                  >
                    <Text style={styles.eyeText}>{visible ? 'ON' : 'OFF'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
        <Card style={[styles.right, wide && { flex: 2 }]}>
          <LayerPanel
            id={selected}
            preset={preset}
            image={images[selected]}
            orientation={orientation}
          />
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  main: { gap: spacing.md },
  mainWide: { flexDirection: 'row', alignItems: 'flex-start' },
  left: { gap: spacing.sm },
  right: {},
  layers: { gap: spacing.xs },
  layerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  layerRowActive: { borderColor: colors.warn },
  layerName: { flex: 1, padding: spacing.sm, minHeight: 44, justifyContent: 'center' },
  layerText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  eye: {
    minWidth: 56,
    minHeight: 36,
    marginRight: spacing.xs,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  eyeOn: { backgroundColor: colors.ok },
  eyeText: { color: colors.text, fontWeight: '800', fontSize: 12 },
});
