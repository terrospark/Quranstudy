import type { ComponentRef, RefObject } from 'react';
import { Platform, type View } from 'react-native';
import { onlyOne } from '../../ui/tapGuard';

/** Whether the phone can hand a picture to another app: never on the web build. */
export async function canShareImage(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sharing = require('expo-sharing') as typeof import('expo-sharing');
    return await Sharing.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Takes a picture of the view (a dhikr's leaf) and offers it to the share sheet; false when it could not. */
export async function shareDhikrImage(card: RefObject<ComponentRef<typeof View> | null>, title: string): Promise<boolean> {
  if (!card.current || !(await canShareImage())) return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sharing = require('expo-sharing') as typeof import('expo-sharing');
    const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
    await onlyOne('share-sheet', () => Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title }));
    return true;
  } catch {
    return false;
  }
}

/** Puts text on the clipboard; false when the phone would not. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}
