import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const NATIVE_GLASS = Platform.OS === 'ios' && isLiquidGlassAvailable();

/**
 * "Liquid glass" surface for controls that float over video or the editor canvas. iOS 26+ uses
 * the system Liquid Glass material; web gets a frosted blur with a light rim; older iOS and
 * Android a translucent dark fill.
 */
export function Glass({
  children,
  style,
  interactive,
  tint,
  testID,
  pointerEvents,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Native glass reacts to touches (buttons). */
  interactive?: boolean;
  /** Optional colour wash, e.g. red for the live pill. */
  tint?: string;
  testID?: string;
  pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
}) {
  if (NATIVE_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme="dark"
        isInteractive={interactive}
        tintColor={tint}
        style={[styles.base, style]}
        testID={testID}
        pointerEvents={pointerEvents}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View
      style={[styles.base, styles.fallback, tint ? { backgroundColor: tint } : null, style]}
      testID={testID}
      pointerEvents={pointerEvents}
    >
      {children}
    </View>
  );
}

const webGlass =
  Platform.OS === 'web'
    ? ({
        backdropFilter: 'blur(22px) saturate(180%)',
        WebkitBackdropFilter: 'blur(22px) saturate(180%)',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(255,255,255,0.06), 0 8px 28px rgba(0,0,0,0.45)',
      } as object)
    : {};

const styles = StyleSheet.create({
  base: { overflow: 'hidden' },
  fallback: {
    backgroundColor: Platform.OS === 'web' ? 'rgba(40,40,44,0.42)' : 'rgba(28,28,30,0.82)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
    ...webGlass,
  },
});
