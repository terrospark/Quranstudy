import { Share } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { onlyOne } from '../../ui/tapGuard';

/**
 * Opens the system share sheet with one sentence. There is no store listing yet, so no URL.
 * A dismissed or unavailable sheet is not an error the user needs to see.
 */
export async function shareJariya(): Promise<void> {
  try {
    await onlyOne('share-sheet', () => Share.share({ message: copy.shareMessage }));
  } catch {
    void haptics.warn();
  }
}
