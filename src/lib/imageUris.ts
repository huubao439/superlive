/**
 * iOS may move the app's data folder when a new build is installed (every Sideloadly install), so
 * the absolute image paths saved by pickImage stop working. This points them at today's folder.
 */
export function rebaseImageUris(json: string, imagesDir: string): string {
  return json.replace(/file:\/\/[^"\\]*?\/Documents\/images\//g, () => imagesDir);
}
