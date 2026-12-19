import { useLayoutEffect, useState } from 'react';
import { Image, PanResponder, StyleSheet, Text, View } from 'react-native';

import {
  clampPosition,
  clampScale,
  ESTIMATED_SIZE,
  layerRect,
  SAFE_MARGIN,
  snapPosition,
  type Orientation,
  type Rect,
} from '../../overlay/geometry';
import type { LayerImage, LayerImages } from '../../overlay/layers';
import {
  LAYER_IDS,
  LAYER_LABELS,
  type LayerId,
  type LayerLayout,
  type OverlayPreset,
} from '../../overlay/types';
import { colors } from '../../theme';

type Props = {
  preset: OverlayPreset;
  images: LayerImages;
  orientation: Orientation;
  selected: LayerId | null;
  onSelect: (id: LayerId) => void;
  setLayout: (id: LayerId, patch: Partial<LayerLayout>) => void;
};

type Guides = { x: number[]; y: number[] };

/**
 * WYSIWYG editing surface: shows the captured overlay PNGs at their output position over a pitch
 * background. Drag a layer to move it (snaps to the safe area and centre lines); drag the round
 * handle to resize.
 */
export function EditorCanvas({
  preset,
  images,
  orientation,
  selected,
  onSelect,
  setLayout,
}: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState<Guides>({ x: [], y: [] });
  const portrait = orientation === 'portrait';

  return (
    <View
      style={[styles.canvas, portrait ? styles.portrait : styles.landscape]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      testID="editor-canvas"
    >
      <PitchBackground portrait={portrait} />
      <View pointerEvents="none" style={styles.safeArea} />
      {size.w > 0 &&
        // Hidden layers are drawn only while selected (faded), and the selected layer is drawn
        // last so it stays grabbable even under a full-frame poster.
        [...LAYER_IDS.filter((id) => id !== selected), ...LAYER_IDS.filter((id) => id === selected)]
          .filter((id) => preset.layout[id].visible || id === selected)
          .map((id) => {
            const layout = preset.layout[id];
            const image = images[id];
            const rect = layerRect(layout, image ?? ESTIMATED_SIZE[id], orientation);
            return (
              <LayerBox
                key={id}
                id={id}
                rect={rect}
                layout={layout}
                image={image}
                canvas={size}
                selected={selected === id}
                onSelect={onSelect}
                setLayout={setLayout}
                setGuides={setGuides}
              />
            );
          })}
      {guides.x.map((g) => (
        <View key={`gx${g}`} pointerEvents="none" style={[styles.guideV, { left: g * size.w }]} />
      ))}
      {guides.y.map((g) => (
        <View key={`gy${g}`} pointerEvents="none" style={[styles.guideH, { top: g * size.h }]} />
      ))}
    </View>
  );
}

type BoxProps = {
  id: LayerId;
  rect: Rect;
  layout: LayerLayout;
  image: LayerImage | undefined;
  canvas: { w: number; h: number };
  selected: boolean;
  onSelect: (id: LayerId) => void;
  setLayout: (id: LayerId, patch: Partial<LayerLayout>) => void;
  setGuides: (g: Guides) => void;
};

type DragStart = { x: number; y: number; scale: number; wPx: number; widthFrac: number };
/** Mutable drag context shared by a layer's two PanResponders (deliberately not React state). */
type DragCtx = { props: BoxProps; start: DragStart };

function beginDrag(ctx: DragCtx) {
  const p = ctx.props;
  ctx.start = {
    x: p.layout.x,
    y: p.layout.y,
    scale: p.layout.scale,
    wPx: Math.max(1, p.rect.w * p.canvas.w),
    widthFrac: p.layout.widthFrac ?? 1,
  };
  p.onSelect(p.id);
}

/** Drag the layer body: move, snapping to safe-area edges and centre lines. */
function createMoveResponder(ctx: DragCtx) {
  const end = () => ctx.props.setGuides({ x: [], y: [] });
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => beginDrag(ctx),
    onPanResponderMove: (_e, g) => {
      const p = ctx.props;
      const nx = ctx.start.x + g.dx / p.canvas.w;
      const ny = ctx.start.y + g.dy / p.canvas.h;
      const snap = snapPosition(nx, ny, p.rect.w, p.rect.h);
      p.setGuides({ x: snap.guidesX, y: snap.guidesY });
      p.setLayout(p.id, { x: snap.x, y: snap.y });
    },
    onPanResponderRelease: end,
    onPanResponderTerminate: end,
  });
}

/** Drag the corner handle: scale the layer (the ticker changes its box width instead). */
function createResizeResponder(ctx: DragCtx) {
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => beginDrag(ctx),
    onPanResponderMove: (_e, g) => {
      const p = ctx.props;
      if (p.id === 'ticker') {
        const widthFrac = Math.min(1, Math.max(0.2, ctx.start.widthFrac + g.dx / p.canvas.w));
        const pos = clampPosition(p.layout.x, p.layout.y, widthFrac, p.rect.h);
        p.setLayout(p.id, { widthFrac, ...pos });
        return;
      }
      const ratio = (ctx.start.wPx + g.dx) / ctx.start.wPx;
      const scale = clampScale(ctx.start.scale * ratio);
      const w = (p.rect.w * scale) / p.layout.scale;
      const h = (p.rect.h * scale) / p.layout.scale;
      p.setLayout(p.id, { scale, ...clampPosition(p.layout.x, p.layout.y, w, h) });
    },
  });
}

function LayerBox(props: BoxProps) {
  const { id, rect, layout, image, canvas, selected } = props;
  const uri = image?.uri ?? null;
  // The PanResponders are created once and read the latest props through this ref.
  // Created once; the responders read the latest props from ctx, updated after each render.
  const [drag] = useState(() => {
    const ctx: DragCtx = { props, start: { x: 0, y: 0, scale: 1, wPx: 1, widthFrac: 1 } };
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

  return (
    <View
      {...move.panHandlers}
      testID={`editor-layer-${id}`}
      style={[
        styles.layer,
        {
          left: rect.x * canvas.w,
          top: rect.y * canvas.h,
          width: rect.w * canvas.w,
          height: rect.h * canvas.h,
          opacity: layout.visible ? 1 : 0.4,
        },
        selected && styles.layerSelected,
      ]}
    >
      {uri ? (
        id === 'ticker' ? (
          <TickerTiles uri={uri} image={image} boxW={rect.w * canvas.w} boxH={rect.h * canvas.h} />
        ) : (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="stretch" />
        )
      ) : (
        <Text style={styles.placeholder}>{LAYER_LABELS[id]}</Text>
      )}
      {!layout.visible && selected ? <Text style={styles.hiddenTag}>hidden</Text> : null}
      {selected ? (
        <View {...resize.panHandlers} style={styles.handle} testID={`editor-handle-${id}`} />
      ) : null}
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

function PitchBackground({ portrait }: { portrait: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#2D6A36' }]} />
      {portrait ? <View style={styles.halfLineH} /> : <View style={styles.halfLineV} />}
      <View style={styles.centreCircle} />
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: '#000', overflow: 'hidden', borderRadius: 8 },
  landscape: { width: '100%', aspectRatio: 16 / 9 },
  portrait: { height: 560, aspectRatio: 9 / 16, alignSelf: 'center' },
  safeArea: {
    position: 'absolute',
    left: `${SAFE_MARGIN * 100}%`,
    right: `${SAFE_MARGIN * 100}%`,
    top: `${SAFE_MARGIN * 100}%`,
    bottom: `${SAFE_MARGIN * 100}%`,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.35)',
  },
  halfLineV: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  halfLineH: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  centreCircle: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 120,
    height: 120,
    marginLeft: -60,
    marginTop: -60,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  layer: { position: 'absolute', cursor: 'move' } as object,
  layerSelected: { outlineWidth: 2, outlineColor: colors.warn, outlineStyle: 'solid' } as object,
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
    top: -18,
    left: 0,
    color: colors.warn,
    fontSize: 11,
    fontWeight: '700',
  },
  handle: {
    position: 'absolute',
    right: -11,
    bottom: -11,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.warn,
    borderWidth: 2,
    borderColor: '#fff',
    cursor: 'nwse-resize',
  } as object,
  guideV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: '#22D3EE' },
  guideH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#22D3EE' },
});
