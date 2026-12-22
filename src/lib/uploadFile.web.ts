/** Web: pickImage returns data: URIs. */
export async function uploadFile(uri: string): Promise<Blob> {
  const blob = await (await fetch(uri)).blob();
  return new File([blob], 'cover.jpg', { type: blob.type || 'image/jpeg' });
}
