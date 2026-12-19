import { PixelRatio, type HostInstance } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

export type CaptureResult = { uri: string; w: number; h: number };

/**
 * Renders an off-screen overlay view to a transparent PNG file.
 * `width`/`height` are the view's size in layout units, which we treat as output pixels, so a
 * 640-wide scoreboard becomes a 640 px PNG designed for a 1920x1080 frame.
 * view-shot 6.1 takes width/height in points on iOS, hence the division by the pixel ratio.
 * (M3: verify the PNG size on device.)
 */
export async function captureLayer(
  view: HostInstance,
  width: number,
  height: number,
): Promise<CaptureResult> {
  const ratio = PixelRatio.get();
  const uri = await captureRef(view, {
    format: 'png',
    result: 'tmpfile',
    width: width / ratio,
    height: height / ratio,
  });
  return { uri, w: width, h: height };
}

/** Deletes a previous capture's temp file. */
export function releaseLayerCapture(uri: string): void {
  if (uri.startsWith('file:')) releaseCapture(uri);
}
