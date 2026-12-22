import { File } from 'expo-file-system';

/** A picked image as a multipart part; its file name makes servers treat it as a file. */
export async function uploadFile(uri: string): Promise<Blob> {
  return new File(uri) as unknown as Blob; // expo's fetch reads File parts itself
}
