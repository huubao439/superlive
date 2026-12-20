import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { EnginePreviewProps, OverlayLayer } from './SuperliveEngine.types';
import { mockState } from './web/mockState';
import { getBoard } from './web/otsvBoard';
import { drawTestPattern } from './web/testPattern';

/**
 * Web mock of the engine's preview surface. It composites the source (webcam or test card) and
 * the overlay PNGs onto one canvas at the output resolution, which is what the native encoders do
 * on the GPU, so what you see here is what viewers would get.
 */
export default function EnginePreview({ style, showLog }: EnginePreviewProps) {
  const s = useSyncExternalStore(mockState.subscribe, mockState.get);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const width = s.config?.width ?? 1280;
  const height = s.config?.height ?? 720;
  const wantCamera = s.previewing && s.config?.source === 'camera';

  // Webcam: getUserMedia needs a secure context (localhost counts).
  useEffect(() => {
    if (!wantCamera) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          width: { ideal: width },
          height: { ideal: height },
          facingMode: s.facing === 'front' ? 'user' : 'environment',
        },
        audio: false,
      })
      .then((ms) => {
        if (cancelled) {
          ms.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = ms;
        video.srcObject = ms;
        void video.play();
        videoRef.current = video;
        setCameraError(null);
      })
      .catch((e: unknown) => setCameraError(e instanceof Error ? e.message : String(e)));

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      videoRef.current = null;
    };
  }, [wantCamera, width, height, s.facing]);

  // Render loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const images = new Map<string, HTMLImageElement>();
    let raf = 0;

    const imageFor = (uri: string): HTMLImageElement => {
      let img = images.get(uri);
      if (!img) {
        img = new Image();
        img.src = uri;
        images.set(uri, img);
        if (images.size > 40) {
          const inUse = new Set(mockState.get().layers.map((l) => l.uri));
          for (const key of images.keys()) if (!inUse.has(key)) images.delete(key);
        }
      }
      return img;
    };

    const frame = (t: number) => {
      const st = mockState.get();
      const W = canvas.width;
      const H = canvas.height;

      if (st.previewFrozen) {
        // Test hook: keep the last frame, as a stuck camera does.
      } else if (!st.previewing) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#93A1BC';
        ctx.font = `${Math.round(H / 18)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('Preview stopped', W / 2, H / 2);
      } else {
        const video = videoRef.current;
        if (st.config?.source === 'camera' && video && video.readyState >= 2) {
          drawCover(ctx, video, video.videoWidth, video.videoHeight, W, H, st.zoom);
        } else {
          drawTestPattern(ctx, W, H, t);
        }
        const layers = [...st.layers].filter((l) => l.visible).sort((a, b) => a.zIndex - b.zIndex);
        for (const layer of layers) {
          // Engine-drawn scoreboards are rendered here every frame (GOAL animation included).
          const board = layer.board ? getBoard(layer.id) : undefined;
          if (board) board.draw(ctx, layer.x * W, layer.y * H, layer.w * W, t);
          else drawLayer(ctx, imageFor(layer.uri), layer, W, H, t);
        }
        if (st.brb) drawBeRightBack(ctx, W, H);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const showCameraError = wantCamera && cameraError;
  return (
    <View style={[styles.root, style]} testID="engine-preview">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        data-testid="engine-canvas"
        style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
      />
      {showCameraError ? (
        <Text style={styles.error}>Camera unavailable ({cameraError}); showing the test card.</Text>
      ) : null}
      {showLog ? (
        <View style={styles.log} pointerEvents="none">
          {s.log.slice(-6).map((line, i) => (
            <Text key={`${i}-${line}`} style={styles.logLine} numberOfLines={1}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Draw a video frame filling the canvas (crop, never letterbox), with a centre digital zoom. */
/** Same card as the iOS engine sends while the app is in the background. */
function drawBeRightBack(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${Math.round(Math.min(W, H) * 0.12)}px sans-serif`;
  ctx.fillText('BE RIGHT BACK', W / 2, H * 0.45);
  ctx.fillStyle = '#93A1BC';
  ctx.font = `600 ${Math.round(Math.min(W, H) * 0.06)}px sans-serif`;
  ctx.fillText('Quay lại ngay', W / 2, H * 0.58);
  ctx.textBaseline = 'alphabetic';
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sw: number,
  sh: number,
  W: number,
  H: number,
  zoom: number,
) {
  const scale = Math.max(W / sw, H / sh) * zoom;
  const cw = W / scale;
  const ch = H / scale;
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  layer: OverlayLayer,
  W: number,
  H: number,
  t: number,
) {
  if (!img.complete || img.naturalWidth === 0) return;
  const x = layer.x * W;
  const y = layer.y * H;
  const w = layer.w * W;
  const h = layer.h * H;
  if (!layer.scroll) {
    ctx.drawImage(img, x, y, w, h);
    return;
  }
  // Ticker: tile the strip at height h and scroll it right-to-left.
  const tileW = (img.naturalWidth * h) / img.naturalHeight;
  if (tileW <= 0) return;
  const offset = ((t / 1000) * layer.scroll.speed * W) % tileW;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let tx = x - offset; tx < x + w; tx += tileW) ctx.drawImage(img, tx, y, tileW, h);
  ctx.restore();
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#000', overflow: 'hidden' },
  error: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    color: '#fff',
    backgroundColor: 'rgba(229,36,59,0.85)',
    padding: 6,
    fontSize: 12,
    borderRadius: 4,
  },
  log: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    maxWidth: '70%',
    backgroundColor: 'rgba(0,0,0,0.55)',
    padding: 6,
    borderRadius: 4,
  },
  logLine: { color: '#9EE6B8', fontSize: 10, fontFamily: 'monospace' },
});
