import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '../theme';

export default function RootLayout() {
  return (
    <>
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
      </Stack>
    </>
  );
}
