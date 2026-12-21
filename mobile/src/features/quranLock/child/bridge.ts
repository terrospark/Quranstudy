// The app side of the child lock on an iPhone: which Learner it is for, telling the phone the Daily
// Portion is read, and letting go. Kept free of api/ and state/ imports (like self/bridge.ts) so
// state/reset.ts, through clearLocal.ts, can use it without an import cycle. Nothing here throws.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { quranSelfLockNative } from '../../../native/quranSelfLock';
import { localDateKey } from '../self/bridge';

/** The Learner this phone's child lock was set up for (the Child Device's Learner). */
export const CHILD_LEARNER_KEY = 'jariya.quranLockChild.learner';
/** Set after a `screen_time_revoked` report went out; cleared when the permission is back. */
export const CHILD_REVOKED_KEY = 'jariya.quranLockChild.revoked-reported';
/** A `screen_time_revoked` report that could not be sent yet. */
export const CHILD_TAMPER_KEY = 'jariya.quranLockChild.tamper-pending';
/** '1' while the Parent asks for the day's adhkar on top of the Daily Portion; copied from the server at each sync. */
export const CHILD_REQUIRE_ADHKAR_KEY = 'jariya.quranLockChild.require-adhkar';

export async function childLockLearner(): Promise<string | null> {
  try {
    return (await AsyncStorage.getItem(CHILD_LEARNER_KEY)) ?? null;
  } catch {
    return null;
  }
}

export async function setChildLockLearner(learnerId: string | null): Promise<void> {
  try {
    if (learnerId) await AsyncStorage.setItem(CHILD_LEARNER_KEY, learnerId);
    else await AsyncStorage.removeItem(CHILD_LEARNER_KEY);
  } catch {
    // Best effort: without it the lock simply stops syncing and fails open after 24 hours.
  }
}

/**
 * The Learner's Daily Portion is read today: open the apps until tomorrow's Lock Start Time.
 * Called at the same moment as the done write, so the shield lifts on the finishing tap (offline
 * too); the server confirms at the next sync. Only the Learner the lock is for counts. When the
 * Parent also asks for the adhkar, nothing opens until `opts.adhkarDone` says it is done.
 */
export async function markChildLockDone(
  learnerId: string | null | undefined,
  now: Date = new Date(),
  opts: { adhkarDone?: boolean } = {},
): Promise<void> {
  try {
    if (!learnerId) return;
    if ((await childLockLearner()) !== learnerId) return;
    if (!opts.adhkarDone && (await AsyncStorage.getItem(CHILD_REQUIRE_ADHKAR_KEY)) === '1') return;
    await quranSelfLockNative.markDoneToday(localDateKey(now));
  } catch {
    // Never surface native problems into the mark-done flow.
  }
}

/** The server refused the tap that marked the day done: take the local mark back, for the same Learner only. */
export async function clearChildLockDone(learnerId: string | null | undefined, now: Date = new Date()): Promise<void> {
  try {
    if (!learnerId) return;
    if ((await childLockLearner()) !== learnerId) return;
    await quranSelfLockNative.clearDoneToday(localDateKey(now));
  } catch {
    // Never surface native problems into the mark-done flow.
  }
}

/**
 * Letting go (sign-out, a revoked device, the lock moved, account deleted): clear the blocking and
 * the saved app choice, give the Screen Time permission back and forget the local keys. Only a
 * phone that holds a child lock does the native part, so a Self-lock phone is left as it was.
 * Fire-and-forget.
 */
export function clearChildLockLocal(): void {
  const run = async () => {
    const holds = (await childLockLearner()) !== null;
    if (holds) {
      await quranSelfLockNative.clearAll();
      await quranSelfLockNative.giveBackAuthorization();
    }
    for (const key of [CHILD_LEARNER_KEY, CHILD_REVOKED_KEY, CHILD_TAMPER_KEY, CHILD_REQUIRE_ADHKAR_KEY]) {
      await AsyncStorage.removeItem(key);
    }
  };
  try {
    void run().catch(() => {});
  } catch {
    // Nothing to clear.
  }
}
