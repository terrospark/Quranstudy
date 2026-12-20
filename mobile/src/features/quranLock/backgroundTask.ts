import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { config } from '../../config';
import { childLockLearner } from './child/bridge';
import { recordBackgroundRun } from './child/spike';
import { syncChildLock } from './child/syncChild';
import { lockedLearnerId, syncQuranLock } from './sync';

export const QURAN_LOCK_TASK = 'jariya-quran-lock-sync';

// Must run at module load so the OS can start the task headlessly.
TaskManager.defineTask(QURAN_LOCK_TASK, async () => {
  try {
    if (Platform.OS === 'ios') {
      // Test build only: note when iOS really woke us, for the Device checks screen.
      if (config.quranLockChildEnabled && config.quranLockSpikeEnabled) await recordBackgroundRun().catch(() => undefined);
      // The child lock of a Child Device's iPhone; no appearance, the module keeps what it has.
      const childId = await childLockLearner();
      if (childId) await syncChildLock(childId);
      return BackgroundTask.BackgroundTaskResult.Success;
    }
    const learnerId = await lockedLearnerId();
    if (learnerId) await syncQuranLock(learnerId);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Keeps the lock config fresh while the app is closed (~every 15 minutes, OS permitting). */
export async function registerQuranLockTask(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(QURAN_LOCK_TASK)) return;
    await BackgroundTask.registerTaskAsync(QURAN_LOCK_TASK, { minimumInterval: 15 });
  } catch {
    // Unsupported (Expo Go, iOS simulator, background refresh off): foreground sync still works.
  }
}
