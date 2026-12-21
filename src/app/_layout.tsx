import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, View } from 'react-native';

import { useEngineBridge } from '../engine/useEngineBridge';
import { OverlayCaptureHost } from '../overlay/OverlayCaptureHost';
import { useEngineOverlaySync } from '../overlay/useEngineOverlaySync';
import { useAppHydrated } from '../store/appStore';
import { colors } from '../theme';

// Web: when this page is the Google / Facebook sign-in popup, pass the result back to the app and close it.
WebBrowser.maybeCompleteAuthSession();

export default function RootLayout() {
  useEngineBridge();
  useEngineOverlaySync();
  // The saved language decides every text: show nothing (black, as the splash) until it is loaded.
  const ready = useAppHydrated();
  if (!ready) return <View style={styles.root} testID="app-loading" />;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="live" options={{ animation: 'fade' }} />
        <Stack.Screen name="overlays/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
      {/* Off-screen overlay renderer: turns every overlay in the library into a PNG. */}
      <OverlayCaptureHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
});
