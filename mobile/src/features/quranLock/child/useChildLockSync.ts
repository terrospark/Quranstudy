import { useEffect } from 'react';
import { AppState } from 'react-native';
import { isChildLockAvailable } from '../../../native/childLock';
import { registerQuranLockTask } from '../backgroundTask';
import { useChildAppearance } from './appearance';
import { childLockLearner } from './bridge';
import { syncChildLock } from './syncChild';

/**
 * On a child's iPhone with the child lock set up: registers the background refresh and re-syncs the
 * Parent's rules on launch and every time the app returns to the foreground. Does nothing on
 * Android, in builds without the flag, or when no child lock was set up on this phone.
 */
export function useChildLockSync(): void {
  const appearance = useChildAppearance();
  useEffect(() => {
    if (!isChildLockAvailable()) return;
    let cancelled = false;
    let sub: { remove(): void } | null = null;
    const sync = async (learnerId: string) => {
      try {
        await syncChildLock(learnerId, { appearance: await appearance() });
      } catch {
        // The next foreground or background run tries again.
      }
    };
    void childLockLearner().then((learnerId) => {
      if (cancelled || !learnerId) return;
      void registerQuranLockTask();
      void sync(learnerId);
      sub = AppState.addEventListener('change', (s) => {
        if (s !== 'active') return;
        // The learner can change (or be cleared) while the app runs; read it again each time.
        void childLockLearner().then((id) => {
          if (id) void sync(id);
        });
      });
    });
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [appearance]);
}
