import { Share } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';

/**
 * Opens the system share sheet with one sentence. There is no store listing yet, so no URL.
 * A dismissed or unavailable sheet is not an error the user needs to see.
 */
export async function shareJariya(): Promise<void> {
  try {
    await Share.share({ message: copy.shareMessage });
  } catch {
    void haptics.warn();
  }
}
