import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { HostInstance, LayoutChangeEvent } from 'react-native';

import { captureLayer, releaseLayerCapture } from '../lib/capture';
import { useOverlayImageStore } from '../store/overlayImageStore';
import { t } from '../i18n';

type CaptureState = {
  view: HostInstance | null;
  size: { w: number; h: number } | null;
  busy: boolean;
  pending: boolean;
  lastUri: string | null;
};

/**
 * Captures one layer. Captures for a layer never overlap: a change that arrives while a capture
 * is running queues exactly one more, which then sees the latest content.
 */
async function captureNow(id: string, st: CaptureState): Promise<void> {
  if (st.busy) {
    st.pending = true;
    return;
  }
  const { view, size } = st;
  if (!view || !size || size.w < 1 || size.h < 1) return;
  st.busy = true;
  try {
    const res = await captureLayer(view, Math.round(size.w), Math.round(size.h));
    const prev = st.lastUri;
    st.lastUri = res.uri;
    useOverlayImageStore.getState().setImage(id, res);
    if (prev && prev !== res.uri) releaseLayerCapture(prev);
  } catch (e) {
    console.warn(`[overlay] capture of ${id} failed`, e);
    // Shown on the live screen's overlay chip, so a failure on the phone is not silent.
    useOverlayImageStore
      .getState()
      .setError(
        id,
        t('Capture failed: {reason}', { reason: e instanceof Error ? e.message : String(e) }),
      );
  } finally {
    st.busy = false;
    if (st.pending) {
      st.pending = false;
      void captureNow(id, st);
    }
  }
}

/**
 * Captures a hidden overlay view to PNG whenever `content` changes (compared by identity),
 * when its size changes, or when an image inside it finishes loading.
 */
export function useLayerCapture(id: string, content: unknown) {
  const state = useRef<CaptureState>({
    view: null,
    size: null,
    busy: false,
    pending: false,
    lastUri: null,
  });
  // The content's natural size, as state so the caller can size the capture box from it (iOS).
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [imageVersion, bumpImage] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    // Wait one frame so the new content is laid out and painted before capturing.
    const st = state.current;
    const t = setTimeout(() => void captureNow(id, st), 16);
    return () => clearTimeout(t);
  }, [id, content, size, imageVersion]);

  const ref = useCallback((view: HostInstance | null) => {
    state.current.view = view;
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const st = state.current;
    if (!st.size || Math.abs(st.size.w - width) > 0.5 || Math.abs(st.size.h - height) > 0.5) {
      st.size = { w: width, h: height };
      setSize(st.size);
    }
  }, []);

  return { ref, onLayout, onImageLoad: bumpImage, size };
}
