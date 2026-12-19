import renderToCanvas from 'html2canvas-pro';
import type { HostInstance } from 'react-native';

import type { CaptureResult } from './capture';

/**
 * Web capture. react-native-view-shot's web path uses html2canvas with its default white
 * background, which would box every overlay in white, so html2canvas-pro is called directly with
 * a transparent background and scale 1 (1 layout px = 1 output px, whatever the screen DPI).
 */
export async function captureLayer(
  view: HostInstance,
  width: number,
  height: number,
): Promise<CaptureResult> {
  // On react-native-web a View ref is the underlying DOM element.
  const el = view as unknown as HTMLElement;
  const canvas = await renderToCanvas(el, {
    backgroundColor: null,
    scale: 1,
    width,
    height,
    useCORS: true,
    logging: false,
  });
  return { uri: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height };
}

export function releaseLayerCapture(_uri: string): void {}
