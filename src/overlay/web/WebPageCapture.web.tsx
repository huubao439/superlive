import { useEffect } from 'react';

import { useOverlayImageStore } from '../../store/overlayImageStore';
import { renderHtml } from '../html/renderHtml';
import { overlayDocument } from '../html/variables';
import type { WebPageCaptureProps } from './WebPageCapture';
import { mark, t } from '../../i18n';

export const WEB_PREVIEW_BLOCKED = mark(
  'This site does not allow the browser preview to read it. The iPhone app loads it directly.',
);

/**
 * Web preview of an embed-URL overlay. A browser can't read another site's pixels, so this fetches
 * the page (works only when the site allows cross-origin requests) and draws a static copy of it,
 * without its scripts. The iPhone app runs the real page (WebPageCapture.tsx).
 */
export function WebPageCapture({
  id,
  url,
  width,
  height,
  refreshSec,
  transparent,
}: WebPageCaptureProps) {
  useEffect(() => {
    let cancelled = false;
    let last: string | null = null;
    const capture = async () => {
      const store = useOverlayImageStore.getState();
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error(t('The page answered {status}', { status: res.status }));
        const html = await res.text();
        const base = `<base href="${url.replace(/"/g, '&quot;')}">`;
        const withBase = /<head[^>]*>/i.test(html)
          ? html.replace(/<head[^>]*>/i, (h) => `${h}${base}`)
          : `${base}${html}`;
        const doc = overlayDocument(
          transparent ? withBase : `<div style="background:#fff;min-height:100%">${withBase}</div>`,
          width,
          height,
        );
        if (doc === last) return;
        last = doc;
        const img = await renderHtml({ doc, width, height });
        if (!cancelled) store.setImage(id, img);
      } catch (e) {
        if (cancelled) return;
        const msg =
          e instanceof TypeError ? t(WEB_PREVIEW_BLOCKED) : String((e as Error).message ?? e);
        store.setError(id, msg);
      }
    };
    void capture();
    const timer = setInterval(() => void capture(), Math.max(5, refreshSec) * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id, url, width, height, refreshSec, transparent]);
  return null;
}
