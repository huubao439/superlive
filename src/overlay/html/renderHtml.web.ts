import renderToCanvas from 'html2canvas-pro';

import { HTML_RENDER_SCRIPT, type RenderJob, type RenderResult } from './renderScript';

type RenderWindow = Window & {
  html2canvas?: typeof renderToCanvas;
  __slRender?: (job: RenderJob) => Promise<RenderResult>;
};

/** Web: runs the shared render script in this page (the iPhone runs it in a hidden WebView). */
export async function renderHtml(job: RenderJob): Promise<RenderResult> {
  const w = window as RenderWindow;
  if (!w.__slRender) {
    w.html2canvas = renderToCanvas;
    // The script is our own constant source (renderScript.ts), not user input.
    new Function(HTML_RENDER_SCRIPT)();
  }
  return w.__slRender!(job);
}
