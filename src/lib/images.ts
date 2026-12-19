import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { newId } from './id';

/** A picked image and its size in pixels after downscaling. */
export type PickedImage = { uri: string; width: number; height: number };

export type PickImageOptions = {
  /** Longest side in px after downscaling. */
  maxSize: number;
  /** PNG keeps transparency (logos); JPEG is smaller (posters). */
  format: 'png' | 'jpeg';
};

/**
 * Picks an image from the gallery, downscales it and copies it into the app's documents folder
 * so it survives app restarts (picker results live in a temporary cache).
 * Returns a file:// URI with the image size, or null if the user cancelled.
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
  });

  const dir = new Directory(Paths.document, 'images');
  dir.create({ idempotent: true, intermediates: true });
  const dest = new File(dir, `${newId()}.${format === 'png' ? 'png' : 'jpg'}`);
  await new File(saved.uri).copy(dest, { overwrite: true });
  return { uri: dest.uri, width: ref.width, height: ref.height };
}
