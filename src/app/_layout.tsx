import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, View } from 'react-native';

import { useEngineBridge } from '../engine/useEngineBridge';
import { OverlayCaptureHost } from '../overlay/OverlayCaptureHost';
import { useEngineOverlaySync } from '../overlay/useEngineOverlaySync';
import { colors } from '../theme';

// Web: when this page is the Google sign-in popup, pass the result back to the app and close it.
WebBrowser.maybeCompleteAuthSession();

export default function RootLayout() {
  useEngineBridge();
  useEngineOverlaySync();

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerUserInterfaceStyle: 'dark',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'SuperLive' }} />
        <Stack.Screen name="destinations" options={{ title: 'Destinations' }} />
        <Stack.Screen name="overlay-editor" options={{ title: 'Overlay Editor' }} />
        <Stack.Screen name="go-live" options={{ title: 'Go Live' }} />
        <Stack.Screen name="live-control" options={{ title: 'Live Control' }} />
        <Stack.Screen name="oauthredirect" options={{ title: 'Signing in' }} />
      </Stack>
      {/* Off-screen overlay renderer: captures scoreboard/logo/banner/ticker/poster to PNGs. */}
      <OverlayCaptureHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
});
