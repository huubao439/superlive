import { Ionicons } from '@expo/vector-icons';
import { memo, useLayoutEffect, useState } from 'react';
import { Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  clampPosition,
  clampScale,
  estimatedSize,
  layerRect,
  SAFE_MARGIN,
  snapPosition,
  type Orientation,
  type Rect,
} from '../../overlay/geometry';
import type { LayerImage, LayerImages } from '../../overlay/layers';
import type { LayerLayout, Overlay } from '../../overlay/types';
import { colors } from '../../theme';
import { useT, t } from '../../i18n';

type Props = {
  overlays: Overlay[];
  images: LayerImages;
  orientation: Orientation;
  selected: string | null;
  onSelect: (id: string) => void;
  /** Tap on empty canvas: drop the selection. */
  onDeselect?: () => void;
  setLayout: (id: string, patch: Partial<LayerLayout>) => void;
  onToggleLock: (id: string) => void;
  /** Canvas size in screen points (the parent fits it to the available space). */
  width: number;
  height: number;
};

type Guides = { x: number[]; y: number[] };
const NO_GUIDES: Guides = { x: [], y: [] };
const sameGuides = (a: Guides, b: Guides) => a.x.join() === b.x.join() && a.y.join() === b.y.join();

/**
 * WYSIWYG editing surface: the overlay PNGs at their output position on a grid. Drag a layer to
 * move it (snaps to the safe area and centre lines); drag the corner handle to resize. While a
 * finger is down only that layer re-renders; the layout is saved once, when it is released.
 */
export function EditorCanvas({
  overlays,
  images,
  orientation,
  selected,
  onSelect,
  onDeselect,
  setLayout,
  onToggleLock,
  width,
  height,
}: Props) {
  const t = useT();
  const [guides, setGuidesState] = useState<Guides>(NO_GUIDES);
  const [setGuides] = useState(
    () => (g: Guides) => setGuidesState((prev) => (sameGuides(prev, g) ? prev : g)),
  );
  const canvas = { w: width, h: height };

  return (
    <View style={[styles.canvas, { width, height }]} testID="editor-canvas">
      {/* Empty canvas under the layers: a tap there deselects. */}
      <Pressable
        onPress={onDeselect}
        style={StyleSheet.absoluteFill}
        accessibilityLabel={t('Deselect')}
        testID="editor-canvas-bg"
      />
      <Grid
        cols={orientation === 'landscape' ? 16 : 9}
        rows={orientation === 'landscape' ? 9 : 16}
      />
      <View pointerEvents="none" style={styles.safeArea} />
      {width > 0 &&
        // Hidden layers are drawn only while selected (faded), and the selected layer is drawn
        // last so it stays grabbable even under a full-frame poster.
        [...overlays.filter((o) => o.id !== selected), ...overlays.filter((o) => o.id === selected)]
          .filter((o) => o.visible || o.id === selected)
          .map((o) => (
            <LayerBox
              key={o.id}
              overlay={o}
              image={images[o.id]}
              orientation={orientation}
              canvasW={canvas.w}
              canvasH={canvas.h}
              selected={selected === o.id}
              onSelect={onSelect}
              setLayout={setLayout}
              setGuides={setGuides}
              onToggleLock={onToggleLock}
            />
          ))}
      {guides.x.map((g) => (
        <View key={`gx${g}`} pointerEvents="none" style={[styles.guideV, { left: g * width }]} />
      ))}
      {guides.y.map((g) => (
        <View key={`gy${g}`} pointerEvents="none" style={[styles.guideH, { top: g * height }]} />
      ))}
    </View>
  );
}

type BoxProps = {
  overlay: Overlay;
  image: LayerImage | undefined;
  orientation: Orientation;
  canvasW: number;
  canvasH: number;
  selected: boolean;
  onSelect: (id: string) => void;
  setLayout: (id: string, patch: Partial<LayerLayout>) => void;
  setGuides: (g: Guides) => void;
  onToggleLock: (id: string) => void;
};

type DragStart = { layout: LayerLayout; rect: Rect };
/** Mutable drag context shared by a layer's two PanResponders (deliberately not React state). */
type DragCtx = {
  props: BoxProps;
  start: DragStart | null;
  draft: LayerLayout | null;
  setDraft: (l: LayerLayout | null) => void;
};

const rectOf = (p: BoxProps, layout: LayerLayout) =>
  layerRect(layout, p.image ?? estimatedSize(p.overlay), p.orientation);

function begin(ctx: DragCtx) {
  const p = ctx.props;
  const layout = p.overlay.layout;
  ctx.start = { layout, rect: rectOf(p, layout) };
  ctx.draft = null;
  p.onSelect(p.overlay.id);
}

function update(ctx: DragCtx, layout: LayerLayout) {
  ctx.draft = layout;
  ctx.setDraft(layout);
}

function commit(ctx: DragCtx) {
  const p = ctx.props;
  p.setGuides(NO_GUIDES);
  if (ctx.draft) {
    const { x, y, scale, widthFrac } = ctx.draft;
    p.setLayout(
      p.overlay.id,
      widthFrac === undefined ? { x, y, scale } : { x, y, scale, widthFrac },
    );
  }
  ctx.draft = null;
  ctx.start = null;
  ctx.setDraft(null);
}

/** Drag the layer body: move, snapping to safe-area edges and centre lines. */
function createMoveResponder(ctx: DragCtx) {
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => begin(ctx),
    onPanResponderMove: (_e, g) => {
      const p = ctx.props;
      const s = ctx.start;
      if (!s || p.overlay.locked) return;
      const nx = s.layout.x + g.dx / p.canvasW;
      const ny = s.layout.y + g.dy / p.canvasH;
      const snap = snapPosition(nx, ny, s.rect.w, s.rect.h);
      p.setGuides({ x: snap.guidesX, y: snap.guidesY });
      update(ctx, { ...s.layout, x: snap.x, y: snap.y });
    },
    onPanResponderRelease: () => commit(ctx),
    onPanResponderTerminate: () => commit(ctx),
  });
}

/** Drag the corner handle: scale the layer (the ticker changes its box width instead). */
function createResizeResponder(ctx: DragCtx) {
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => begin(ctx),
    onPanResponderMove: (_e, g) => {
      const p = ctx.props;
      const s = ctx.start;
      if (!s || p.overlay.locked) return;
      if (p.overlay.kind === 'ticker') {
        const widthFrac = Math.min(1, Math.max(0.2, s.rect.w + g.dx / p.canvasW));
        update(ctx, {
          ...s.layout,
          widthFrac,
          ...clampPosition(s.layout.x, s.layout.y, widthFrac, s.rect.h),
        });
        return;
      }
      const wPx = Math.max(1, s.rect.w * p.canvasW);
      const scale = clampScale(s.layout.scale * ((wPx + g.dx) / wPx));
      const k = scale / s.layout.scale;
      update(ctx, {
        ...s.layout,
        scale,
        ...clampPosition(s.layout.x, s.layout.y, s.rect.w * k, s.rect.h * k),
      });
    },
    onPanResponderRelease: () => commit(ctx),
    onPanResponderTerminate: () => commit(ctx),
  });
}

const LayerBox = memo(function LayerBox(props: BoxProps) {
  const { overlay, image, canvasW, canvasH, selected, onToggleLock } = props;
  const { id } = overlay;
  const [draft, setDraft] = useState<LayerLayout | null>(null);
  // Created once; the responders read the latest props from ctx, updated after each render.
  const [drag] = useState(() => {
    const ctx: DragCtx = { props, start: null, draft: null, setDraft };
    return {
      setProps: (p: BoxProps) => {
        ctx.props = p;
      },
      move: createMoveResponder(ctx),
      resize: createResizeResponder(ctx),
    };
  });
  useLayoutEffect(() => {
    drag.setProps(props);
  });
  const { move, resize } = drag;
  const rect = rectOf(props, draft ?? overlay.layout);
  const uri = image?.uri ?? null;
  const boxW = rect.w * canvasW;
  const boxH = rect.h * canvasH;

  return (
    <View
      {...move.panHandlers}
      testID={`editor-layer-${id}`}
      accessibilityLabel={overlay.name}
      style={[
        styles.layer,
        {
          left: rect.x * canvasW,
          top: rect.y * canvasH,
          width: boxW,
          height: boxH,
          opacity: overlay.visible ? 1 : 0.45,
        },
        overlay.locked ? styles.locked : null,
      ]}
    >
      {uri ? (
        overlay.kind === 'ticker' ? (
          <TickerTiles uri={uri} image={image} boxW={boxW} boxH={boxH} />
        ) : (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="stretch" />
        )
      ) : (
        <Text style={styles.placeholder}>{overlay.name}</Text>
      )}
      {selected ? (
        // Built-in graphics get the dotted teal frame; HTML / web content the colour-wheel one.
        overlay.kind === 'html' || overlay.kind === 'web' ? (
          <RainbowBorder />
        ) : (
          <View style={styles.dotted} pointerEvents="none" />
        )
      ) : null}
      {selected ? (
        <Pressable
          onPress={() => onToggleLock(id)}
          style={styles.lockBadge}
          accessibilityLabel={overlay.locked ? t('Unlock position') : t('Lock position')}
          testID={`editor-lock-${id}`}
        >
          <Ionicons
            name={overlay.locked ? 'lock-closed' : 'lock-open-outline'}
            size={16}
            color="#111"
          />
        </Pressable>
      ) : null}
      {!overlay.visible && selected ? <Text style={styles.hiddenTag}>hidden</Text> : null}
      {selected && !overlay.locked ? (
        <View {...resize.panHandlers} style={styles.handle} testID={`editor-handle-${id}`}>
          <Ionicons name="resize" size={18} color={colors.teal} />
        </View>
      ) : null}
    </View>
  );
});

const RAINBOW_SEGMENTS = 14;
const RAINBOW = Array.from(
  { length: RAINBOW_SEGMENTS * 4 },
  (_, i) => `hsl(${Math.round((i * 360) / (RAINBOW_SEGMENTS * 4) + 140) % 360}, 100%, 55%)`,
);

/** Selection frame: a colour-wheel gradient running around the layer. */
function RainbowBorder() {
  const edge = (from: number) =>
    RAINBOW.slice(from * RAINBOW_SEGMENTS, (from + 1) * RAINBOW_SEGMENTS).map((c) => (
      <View key={c} style={{ flex: 1, backgroundColor: c }} />
    ));
  return (
    <View pointerEvents="none" style={styles.rainbow}>
      <View style={[styles.edgeH, { top: 0 }]}>{edge(0)}</View>
      <View style={[styles.edgeV, { right: 0 }]}>{edge(1)}</View>
      <View style={[styles.edgeH, { bottom: 0, flexDirection: 'row-reverse' }]}>{edge(2)}</View>
      <View style={[styles.edgeV, { left: 0, flexDirection: 'column-reverse' }]}>{edge(3)}</View>
    </View>
  );
}

/** Static preview of the ticker strip, tiled like the engine does (without the scrolling). */
function TickerTiles({
  uri,
  image,
  boxW,
  boxH,
}: {
  uri: string;
  image?: LayerImage;
  boxW: number;
  boxH: number;
}) {
  const tileW = image && image.h > 0 ? (image.w * boxH) / image.h : boxW;
  const count = Math.min(20, Math.ceil(boxW / Math.max(tileW, 1)));
  return (
    <View style={styles.tickerClip}>
      {Array.from({ length: count }, (_, i) => (
        <Image
          key={i}
          source={{ uri }}
          style={{ width: tileW, height: boxH }}
          resizeMode="stretch"
        />
      ))}
    </View>
  );
}

function Grid({ cols, rows }: { cols: number; rows: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: cols - 1 }, (_, i) => (
        <View key={`c${i}`} style={[styles.gridV, { left: `${((i + 1) * 100) / cols}%` }]} />
      ))}
      {Array.from({ length: rows - 1 }, (_, i) => (
        <View key={`r${i}`} style={[styles.gridH, { top: `${((i + 1) * 100) / rows}%` }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dotted: {
    position: 'absolute',
    left: -3,
    top: -3,
    right: -3,
    bottom: -3,
    borderWidth: 2,
    borderStyle: 'dotted',
    borderColor: colors.teal,
  },
  canvas: { backgroundColor: '#1C1C1E', overflow: 'visible' },
  safeArea: {
    position: 'absolute',
    left: `${SAFE_MARGIN * 100}%`,
    right: `${SAFE_MARGIN * 100}%`,
    top: `${SAFE_MARGIN * 100}%`,
    bottom: `${SAFE_MARGIN * 100}%`,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.12)',
  },
  gridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  gridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  layer: { position: 'absolute', cursor: 'move' } as object,
  locked: { cursor: 'default' } as object,
  rainbow: { position: 'absolute', left: -3, right: -3, top: -3, bottom: -3 },
  edgeH: { position: 'absolute', left: 0, right: 0, height: 3, flexDirection: 'row' },
  edgeV: { position: 'absolute', top: 0, bottom: 0, width: 3, flexDirection: 'column' },
  lockBadge: {
    position: 'absolute',
    left: -14,
    top: -14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(235,235,235,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerClip: { flex: 1, overflow: 'hidden', flexDirection: 'row' },
  placeholder: {
    flex: 1,
    color: '#fff',
    fontSize: 11,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#fff',
  },
  hiddenTag: {
    position: 'absolute',
    top: -22,
    left: 20,
    color: colors.warn,
    fontSize: 11,
    fontWeight: '700',
  },
  handle: {
    position: 'absolute',
    right: -15,
    bottom: -15,
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'nwse-resize',
  } as object,
  guideV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: '#22D3EE' },
  guideH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#22D3EE' },
});
