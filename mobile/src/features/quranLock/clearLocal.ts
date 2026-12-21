import AsyncStorage from '@react-native-async-storage/async-storage';
import { quranLockNative } from '../../native/quranLock';
import { clearChildLockLocal } from './child/bridge';
import { clearSelfLockLocal } from './self/bridge';

// Kept free of api/ and state/ imports so state/reset.ts can use it without an
// import cycle (sync.ts imports the api client, which imports reset).
export const CACHE_KEY = 'jariya.quran-lock.cache';
export const TAMPER_KEY = 'jariya.quran-lock.tamper-pending';

/**
 * Forgets Quran Lock on this phone: stops the native guard and removes the local
 * cache and pending tamper reports. Fire-and-forget; never throws, so sign-out stays instant.
 */
export function clearQuranLockLocal(): void {
  try {
    void Promise.resolve(quranLockNative.clear()).catch(() => {});
  } catch {
    // Native module missing or throwing: nothing to stop.
  }
  // The iPhone self-lock belongs to the signed-out Learner too.
  clearSelfLockLocal();
  // And the child lock of a Child Device's iPhone: clears the blocking and gives the permission back.
  clearChildLockLocal();
  for (const key of [CACHE_KEY, TAMPER_KEY]) {
    try {
      void Promise.resolve(AsyncStorage.removeItem(key)).catch(() => {});
    } catch {
      // Best effort.
    }
  }
}
