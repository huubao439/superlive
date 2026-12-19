import { StyleSheet, Text, View } from 'react-native';

import type { EnginePreviewProps } from './SuperliveEngine.types';

/**
 * Android preview placeholder (Android is on hold). iOS uses EnginePreview.ios.tsx (HaishinKit view);
 * web uses EnginePreview.web.tsx.
 */
export default function EnginePreview({ style }: EnginePreviewProps) {
  return (
    <View style={[styles.root, style]} testID="engine-preview">
      <Text style={styles.text}>Native preview is not available on this platform yet.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  text: { color: '#93A1BC', fontSize: 13, textAlign: 'center', padding: 12 },
});
