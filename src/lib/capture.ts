import { PixelRatio, Platform, type HostInstance } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

export type CaptureResult = { uri: string; w: number; h: number };

/**
 * Renders an off-screen overlay view to a transparent PNG file.
 * `width`/`height` are the view's size in layout units, which we treat as output pixels (a
 * 540-wide scoreboard is designed for a 1920x1080 frame); they are returned as the layer's size.
 *
 * iOS: the overlay views live off-screen (OverlayCaptureHost puts them at x = -12000), so the
 * capture uses view-shot's renderInContext mode; the default drawViewHierarchyInRect path
 * snapshots what the screen shows. renderInContext always draws the view at its own size and
 * the device scale, and does not fit it into a requested width/height: asking for
 * width/ratio x height/ratio points captured only the top-left third on a 3x iPhone (twice,
 * also with a scale transform inside the box). So no size is requested on iOS: the PNG is the
 * whole view at device resolution (e.g. 1620x291 for the 540x97 scoreboard), and the engine
 * scales each image to its layer's box anyway (HaishinKit ImageScreenObject), so it is just
 * sharper. Android scales correctly with width/height in pixels.
 */
export async function captureLayer(
  view: HostInstance,
  width: number,
  height: number,
): Promise<CaptureResult> {
  const uri = await captureRef(
    view,
    Platform.OS === 'ios'
      ? { format: 'png', result: 'tmpfile', useRenderInContext: true }
      : {
          format: 'png',
          result: 'tmpfile',
          width: width / PixelRatio.get(),
          height: height / PixelRatio.get(),
        },
  );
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
