import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { config } from '../../config';
import { useChildDevice } from '../../state/childDevice';
import { registerQuranLockTask } from './backgroundTask';
import { syncQuranLock } from './sync';

/**
 * On a child's phone: registers the background refresh and re-syncs Quran Lock
 * from the server on launch and every time the app returns to the foreground.
 * Does nothing on a parent or adult device.
 */
export function useQuranLockSync(): void {
  const learnerId = useChildDevice((s) => s.learnerId);
  useEffect(() => {
    // The iPhone has its own sync (child/useChildLockSync.ts).
    if (Platform.OS === 'ios') return;
    if (!config.quranLockEnabled || !learnerId) return;
    void registerQuranLockTask();
    void syncQuranLock(learnerId).catch(() => {});
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void syncQuranLock(learnerId).catch(() => {});
    });
    return () => sub.remove();
  }, [learnerId]);
}
