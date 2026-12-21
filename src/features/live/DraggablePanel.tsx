import { Ionicons } from '@expo/vector-icons';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useT } from '../../i18n';

export type PanelPos = { x: number; y: number };
/** Where the panel may go, in screen points (e.g. the safe area). */
export type PanelBounds = { left: number; top: number; right: number; bottom: number };

type Props = {
  /** Saved top-left corner as fractions of the bounds; null = `defaultPos`. */
  pos: PanelPos | null;
  /** Where the panel sits until moved, as fractions of the bounds (default: left, centred). */
  defaultPos?: PanelPos;
  onMove: (pos: PanelPos | null) => void;
  bounds: PanelBounds;
  gap: number;
  testID?: string;
  children: ReactNode;
};

type Size = { w: number; h: number };
type Ctx = {
  props: Props;
  size: Size;
  start: { left: number; top: number; at: number } | null;
  setDrag: (d: { left: number; top: number } | null) => void;
  last: { left: number; top: number } | null;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Top-left of the panel in points for a saved position (or the default one), kept inside. */
function placeOf(props: Props, size: Size) {
  const { bounds: b, pos } = props;
  const spanW = Math.max(0, b.right - b.left - size.w);
  const spanH = Math.max(0, b.bottom - b.top - size.h);
  const p = pos ?? props.defaultPos ?? { x: 0, y: 0.5 };
  return { left: b.left + clamp(p.x, 0, 1) * spanW, top: b.top + clamp(p.y, 0, 1) * spanH };
}

function createResponder(ctx: Ctx) {
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      const p = placeOf(ctx.props, ctx.size);
      ctx.start = { ...p, at: Date.now() };
      ctx.last = null;
    },
    onPanResponderMove: (_e, g) => {
      if (!ctx.start) return;
      const b = ctx.props.bounds;
      const next = {
        left: clamp(ctx.start.left + g.dx, b.left, Math.max(b.left, b.right - ctx.size.w)),
        top: clamp(ctx.start.top + g.dy, b.top, Math.max(b.top, b.bottom - ctx.size.h)),
      };
      ctx.last = next;
      ctx.setDrag(next);
    },
    onPanResponderRelease: (_e, g) => {
      const start = ctx.start;
      ctx.start = null;
      ctx.setDrag(null);
      if (!start) return;
      const still = Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6;
      // Long-press the grip without moving: back to the default place.
      if (still) {
        if (Date.now() - start.at > 600) ctx.props.onMove(null);
        return;
      }
      const last = ctx.last ?? start;
      const b = ctx.props.bounds;
      const spanW = Math.max(1, b.right - b.left - ctx.size.w);
      const spanH = Math.max(1, b.bottom - b.top - ctx.size.h);
      ctx.props.onMove({ x: (last.left - b.left) / spanW, y: (last.top - b.top) / spanH });
    },
    onPanResponderTerminate: () => {
      ctx.start = null;
      ctx.setDrag(null);
    },
  });
}

/**
 * A floating column the user can drag anywhere on the live screen by its grip (top). The saved
 * position is relative to the bounds, so it survives rotation and different screen sizes.
 */
export function DraggablePanel(props: Props) {
  const t = useT();
  const { gap, testID, children } = props;
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ left: number; top: number } | null>(null);
  // Created once; the responder reads the latest props and size from ctx (updated after render).
  const [drag$] = useState(() => {
    const ctx: Ctx = { props, size, start: null, setDrag, last: null };
    return {
      sync: (p: Props, s: Size) => {
        ctx.props = p;
        ctx.size = s;
      },
      responder: createResponder(ctx),
    };
  });
  useLayoutEffect(() => {
    drag$.sync(props, size);
  });
  const { responder } = drag$;
  const place = drag ?? placeOf(props, size);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) {
      setSize({ w: width, h: height });
    }
  };
  return (
    <View
      onLayout={onLayout}
      pointerEvents="box-none"
      style={[styles.panel, { left: place.left, top: place.top, gap }]}
      testID={testID}
    >
      <View
        {...responder.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={t('Move the match buttons (long-press to put them back)')}
        style={[styles.grip, drag && styles.gripActive]}
        hitSlop={8}
        testID={testID ? `${testID}-grip` : undefined}
      >
        <Ionicons name="move" size={13} color="rgba(255,255,255,0.85)" />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', alignItems: 'flex-start' },
  grip: {
    width: 34,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  gripActive: { backgroundColor: 'rgba(255,31,31,0.85)' },
});
