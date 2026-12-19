import { StyleSheet, Text, View } from 'react-native';

import type { EnginePreviewProps } from './SuperliveEngine.types';

/**
 * Native preview surface. M3 replaces this placeholder with the HaishinKit view
 * (requireNativeView). It is a plain view for now so the iOS build keeps working.
 */
export default function EnginePreview({ style }: EnginePreviewProps) {
  return (
    <View style={[styles.root, style]} testID="engine-preview">
      <Text style={styles.text}>Native preview arrives in M3 (iOS engine).</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  text: { color: '#93A1BC', fontSize: 13, textAlign: 'center', padding: 12 },
});
