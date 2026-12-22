import * as Clipboard from 'expo-clipboard';

export const copyText = (text: string) => Clipboard.setStringAsync(text);
