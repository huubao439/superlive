import { PixelRatio, type HostInstance } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

export type CaptureResult = { uri: string; w: number; h: number };

/**
 * Renders an off-screen overlay view to a transparent PNG file.
 * `width`/`height` are the view's size in layout units, which we treat as output pixels, so a
 * 640-wide scoreboard becomes a 640 px PNG designed for a 1920x1080 frame.
 * view-shot 6.1 takes width/height in points on iOS, hence the division by the pixel ratio.
 *
 * useRenderInContext: the overlay views live off-screen (OverlayCaptureHost puts them at
 * x = -12000). view-shot's default iOS path, drawViewHierarchyInRect, snapshots what the screen
 * shows, so off-screen views came back as blank transparent PNGs while still reporting success
 * (seen on device: scoreboard, banner and ticker were "on" but invisible). renderInContext draws
 * the layer tree directly and works off-screen; our overlay views are plain View/Text/Image,
 * which it handles. Android ignores the option.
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
    useRenderInContext: true,
  });
  return { uri: toFileUri(uri), w: width, h: height };
}

const FILE_PREFIX = 'file://';

/**
 * view-shot's iOS "tmpfile" result is a bare path (/var/.../tmp/ReactNative/x.png), not a URL.
 * The engine contract wants file:// URIs: Swift's URL(string:) on a bare path is not a file URL,
 * so the PNG silently failed to load and every non-HTML overlay went on air as an empty layer.
 */
export function toFileUri(path: string): string {
  return path.startsWith('/') ? FILE_PREFIX + encodeURI(path) : path;
}

/** Deletes a previous capture's temp file (view-shot only accepts its own bare temp path). */
export function releaseLayerCapture(uri: string): void {
  if (uri.startsWith(FILE_PREFIX)) releaseCapture(decodeURI(uri.slice(FILE_PREFIX.length)));
}
