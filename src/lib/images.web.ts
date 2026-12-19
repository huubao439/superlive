import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { PickedImage, PickImageOptions } from './images';

/**
 * Web version of pickImage: there is no file system, so the downscaled image is returned as a
 * data: URI and persisted inside the overlay library (localStorage, ~5 MB budget, hence the downscale).
 */
export async function pickImage({
  maxSize,
  format,
}: PickImageOptions): Promise<PickedImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];

  const ctx = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > maxSize) {
    ctx.resize(
      asset.width >= asset.height
        ? { width: maxSize, height: null }
        : { width: null, height: maxSize },
    );
  }
  const ref = await ctx.renderAsync();
  const saved = await ref.saveAsync({
    format: format === 'png' ? SaveFormat.PNG : SaveFormat.JPEG,
    compress: format === 'png' ? 1 : 0.85,
    base64: true,
  });
  const size = { width: ref.width, height: ref.height };
  if (!saved.base64) return { uri: saved.uri, ...size };
  return { uri: `data:image/${format};base64,${saved.base64}`, ...size };
}
