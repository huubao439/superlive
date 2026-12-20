import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { engine } from '../../engine';
import { framePoint, type Size } from './framePoint';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;

const clampZoom = (z: number) => Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)) * 100) / 100;

type Touch = { pageX: number; pageY: number; locationX: number; locationY: number };

const distance = (a: Touch, b: Touch) => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);

/**
 * The camera's own gestures over the preview, as in the phone's camera app: tap to focus (a
 * yellow square shows where) and two-finger pinch to zoom. On a computer the mouse wheel or a
 * trackpad pinch zooms. Sits under the live controls, so buttons still get their taps.
 */
export function CameraGestures({
  zoom,
  onZoom,
  aspect,
}: {
  zoom: number;
  /** Called while pinching; the parent shows the level and sends it to the engine. */
  onZoom: (zoom: number) => void;
  /** Width / height of the video frame (16/9 landscape, 9/16 portrait). */
  aspect: number;
}) {
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [focus, setFocus] = useState<{ x: number; y: number; key: number } | null>(null);
  const [anim] = useState(() => new Animated.Value(0));
  const gesture = useRef<{
    startX: number;
    startY: number;
    at: number;
    pinch: { dist: number; zoom: number } | null;
    pinched: boolean;
  } | null>(null);
  const zoomRef = useRef(zoom);
  const viewRef = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Focus square: grows in, then fades out.
  useEffect(() => {
    if (!focus) return;
    anim.setValue(0);
    Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(anim, { toValue: 2, duration: 300, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setFocus((f) => (f?.key === focus.key ? null : f));
    });
  }, [focus, anim]);

  // Computer: wheel / trackpad pinch zooms (web only).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = viewRef.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
      onZoom(clampZoom(zoomRef.current * factor));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoom]);

  const touches = (e: GestureResponderEvent) => e.nativeEvent.touches as unknown as Touch[];

  const onGrant = (e: GestureResponderEvent) => {
    const t = e.nativeEvent;
    gesture.current = {
      startX: t.locationX,
      startY: t.locationY,
      at: Date.now(),
      pinch: null,
      pinched: false,
    };
  };

  const onMove = (e: GestureResponderEvent) => {
    const g = gesture.current;
    if (!g) return;
    const list = touches(e);
    if (list.length >= 2) {
      const [a, b] = list as [Touch, Touch];
      const d = distance(a, b);
      if (!g.pinch) g.pinch = { dist: Math.max(d, 1), zoom: zoomRef.current };
      g.pinched = true;
      const next = clampZoom(g.pinch.zoom * (d / g.pinch.dist));
      if (Math.abs(next - zoomRef.current) >= 0.02) onZoom(next);
    } else {
      g.pinch = null; // one finger left: a new pinch starts from the current zoom
    }
  };

  const onRelease = (e: GestureResponderEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.pinched) return;
    const t = e.nativeEvent;
    const moved = Math.hypot(t.locationX - g.startX, t.locationY - g.startY);
    if (moved > 12 || Date.now() - g.at > 600) return;
    const p = framePoint(size, aspect, t.locationX, t.locationY);
    if (!p) return;
    engine.setFocusPoint(p.x, p.y);
    setFocus({ x: t.locationX, y: t.locationY, key: Date.now() });
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const scale = anim.interpolate({ inputRange: [0, 1, 2], outputRange: [1.6, 1, 1] });
  const opacity = anim.interpolate({ inputRange: [0, 1, 1.6, 2], outputRange: [0, 1, 1, 0] });

  return (
    <View
      ref={viewRef}
      style={StyleSheet.absoluteFill}
      onLayout={onLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={onGrant}
      onResponderMove={onMove}
      onResponderRelease={onRelease}
      onResponderTerminate={() => {
        gesture.current = null;
      }}
      accessibilityLabel="Camera: tap to focus, pinch to zoom"
      testID="live-camera-surface"
    >
      {focus ? (
        <Animated.View
          pointerEvents="none"
          testID="live-focus"
          style={[
            styles.focus,
            { left: focus.x - 36, top: focus.y - 36, opacity, transform: [{ scale }] },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  focus: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderWidth: 1.5,
    borderColor: '#FFD60A',
    borderRadius: 4,
  },
});
