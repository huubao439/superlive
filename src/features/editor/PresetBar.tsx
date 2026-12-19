import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, Field } from '../../components/ui';
import { confirm } from '../../lib/confirm';
import { usePresetStore } from '../../store/presetStore';
import { spacing } from '../../theme';

/** Preset picker plus New / Duplicate / Rename / Delete. */
export function PresetBar() {
  const presets = usePresetStore((s) => s.presets);
  const activeId = usePresetStore((s) => s.activeId);
  const { selectPreset, createPreset, duplicatePreset, renamePreset, deletePreset } =
    usePresetStore.getState();
  const active = presets.find((p) => p.id === activeId) ?? presets[0];
  const [renaming, setRenaming] = useState<string | null>(null);

  if (!active) return null;

  const onDelete = async () => {
    if (presets.length <= 1) return;
    if (await confirm('Delete preset?', `"${active.name}" will be deleted.`, 'Delete'))
      deletePreset(active.id);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {presets.map((p) => (
          <Button
            key={p.id}
            label={p.name}
            size="sm"
            variant={p.id === active.id ? 'primary' : 'secondary'}
            onPress={() => selectPreset(p.id)}
            testID={`preset-${p.name}`}
          />
        ))}
      </ScrollView>
      {renaming !== null ? (
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            <Field
              label="Preset name"
              value={renaming}
              onChangeText={setRenaming}
              autoFocus
              testID="preset-name"
            />
          </View>
          <Button
            label="Save"
            variant="primary"
            onPress={() => {
              if (renaming.trim()) renamePreset(active.id, renaming.trim());
              setRenaming(null);
            }}
            style={{ alignSelf: 'flex-end' }}
            testID="preset-name-save"
          />
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            label="New"
            size="sm"
            onPress={() => createPreset(`Preset ${presets.length + 1}`)}
            testID="preset-new"
          />
          <Button
            label="Duplicate"
            size="sm"
            onPress={() => duplicatePreset(active.id)}
            testID="preset-duplicate"
          />
          <Button
            label="Rename"
            size="sm"
            onPress={() => setRenaming(active.name)}
            testID="preset-rename"
          />
          <Button
            label="Delete"
            size="sm"
            variant="ghost"
            onPress={() => void onDelete()}
            disabled={presets.length <= 1}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  chips: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
