import { StyleSheet, View } from 'react-native';

import { EnginePreview } from '../../engine';
import type { Orientation } from '../../overlay/geometry';

/** The engine preview at the output aspect ratio. */
export function PreviewBox({
  orientation,
  showLog,
  maxHeight = 420,
}: {
  orientation: Orientation;
  showLog?: boolean;
  maxHeight?: number;
}) {
  const portrait = orientation === 'portrait';
  return (
    <View style={portrait ? [styles.portrait, { height: maxHeight }] : styles.landscape}>
      <EnginePreview style={StyleSheet.absoluteFill} showLog={showLog} />
    </View>
  );
}

const styles = StyleSheet.create({
  landscape: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  portrait: {
    aspectRatio: 9 / 16,
    alignSelf: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
});
