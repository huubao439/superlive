/** Yes/No dialog. react-native-web's Alert is a no-op, so the browser's confirm() is used. */
export async function confirm(
  title: string,
  message: string,
  _confirmLabel = 'OK',
): Promise<boolean> {
  return window.confirm(`${title}\n\n${message}`);
}
