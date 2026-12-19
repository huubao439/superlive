import { useEffect, useRef } from 'react';

import { useOverlayImageStore } from '../store/overlayImageStore';
import { renderHtml } from './html/renderHtml';
import type { RenderJob } from './html/renderScript';

type State = { busy: boolean; next: RenderJob | null };

/**
 * Renders an HTML overlay to PNG whenever its filled-in document or size changes. Renders never
 * overlap: while one runs, only the latest change is kept and rendered next (typing in the editor
 * or a ticking clock never builds a queue).
 */
export function useHtmlCapture(id: string, doc: string, width: number, height: number): void {
  const state = useRef<State>({ busy: false, next: null });

  useEffect(() => {
    const st = state.current;
    st.next = {
      doc,
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    };
    void run(id, st);
  }, [id, doc, width, height]);
}

async function run(id: string, st: State): Promise<void> {
  if (st.busy || !st.next) return;
  const job = st.next;
  st.next = null;
  st.busy = true;
  try {
    const res = await renderHtml(job);
    useOverlayImageStore.getState().setImage(id, res);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.warn(`[overlay] HTML render of ${id} failed`, message);
    useOverlayImageStore.getState().setError(id, message);
  } finally {
    st.busy = false;
    if (st.next) void run(id, st);
  }
}
