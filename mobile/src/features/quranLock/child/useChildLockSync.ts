import { useEffect } from 'react';
import { AppState } from 'react-native';
import { isChildLockAvailable } from '../../../native/childLock';
import { useChildDevice } from '../../../state/childDevice';
import { registerQuranLockTask } from '../backgroundTask';
import { useChildAppearance } from './appearance';
import { childLockLearner } from './bridge';
import { adoptChildLock, syncChildLock } from './syncChild';

/**
 * On a child's iPhone: registers the background refresh and re-syncs the Parent's rules on launch
 * and every time the app returns to the foreground. A Child Device that has no child lock yet only
 * introduces itself (the server learns it is an iPhone, so setup can start), and takes over a lock
 * the server holds for it when the phone still has its app choice. Does nothing on Android or in
 * builds without the flag.
 */
export function useChildLockSync(): void {
  const appearance = useChildAppearance();
  // Pairing happens after launch: a new Child Device learner starts this over.
  const deviceLearner = useChildDevice((s) => s.learnerId);
  useEffect(() => {
    if (!isChildLockAvailable()) return;
    let cancelled = false;
    let registered = false;
    const register = () => {
      if (registered) return;
      registered = true;
      void registerQuranLockTask();
    };
    const run = async () => {
      try {
        const stored = await childLockLearner();
        if (cancelled) return;
        if (stored) {
          register();
          await syncChildLock(stored, { appearance: await appearance() });
          return;
        }
        const deviceLearnerNow = useChildDevice.getState().learnerId ?? deviceLearner;
        if (!deviceLearnerNow) return;
        if ((await adoptChildLock(deviceLearnerNow, { appearance: await appearance() })) === 'adopted') register();
      } catch {
        // The next foreground or background run tries again.
      }
    };
    void run();
    const sub = AppState.addEventListener('change', (s) => {
      // The learner can change (or be cleared) while the app runs; read it again each time.
      if (s === 'active') void run();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [appearance, deviceLearner]);
}
