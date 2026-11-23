import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { lockedLearnerId, syncQuranLock } from './sync';

export const QURAN_LOCK_TASK = 'jariya-quran-lock-sync';

// Must run at module load so the OS can start the task headlessly.
TaskManager.defineTask(QURAN_LOCK_TASK, async () => {
  try {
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
