// The app side of the iPhone self-lock: who owns it, and telling the phone the
// Daily Portion is read. Kept free of api/ and state/ imports so state/reset.ts
// (through clearLocal.ts) can use it without an import cycle. Nothing here throws.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSelfLockAvailable, quranSelfLockNative } from '../../../native/quranSelfLock';

/** The Learner who turned the self-lock on; only their Daily Portion opens it. */
export const OWNER_KEY = 'jariya.quranSelfLock.owner';

/** yyyy-mm-dd in the phone's own time zone, the day the Screen Time extensions use. */
export function localDateKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function selfLockOwner(): Promise<string | null> {
  try {
    return (await AsyncStorage.getItem(OWNER_KEY)) ?? null;
  } catch {
    return null;
  }
}

export async function setSelfLockOwner(learnerId: string | null): Promise<void> {
  try {
    if (learnerId) await AsyncStorage.setItem(OWNER_KEY, learnerId);
    else await AsyncStorage.removeItem(OWNER_KEY);
  } catch {
    // Best effort: without an owner nothing unlocks early, and reading still counts on the server.
  }
}

/**
 * The Learner's Daily Portion is read today: open the blocked apps until tomorrow's Lock Start
 * Time. Called optimistically (offline too), so the shield lifts on the tap that finishes it.
 * Another Learner on the same account (a child profile) never opens the owner's lock.
 */
export async function markSelfLockDone(learnerId: string | null | undefined, now: Date = new Date()): Promise<void> {
  if (!learnerId || !isSelfLockAvailable()) return;
  if ((await selfLockOwner()) !== learnerId) return;
  await quranSelfLockNative.markDoneToday(localDateKey(now));
}

/** The server refused the tap that marked the day done: take the local mark back, for the same owner only. */
export async function clearSelfLockDone(learnerId: string | null | undefined, now: Date = new Date()): Promise<void> {
  if (!learnerId || !isSelfLockAvailable()) return;
  if ((await selfLockOwner()) !== learnerId) return;
  await quranSelfLockNative.clearDoneToday(localDateKey(now));
}

/** The owner has no Daily Portion any more, so there is nothing to read: turn the lock off. */
export async function disableSelfLock(): Promise<void> {
  if (!isSelfLockAvailable()) return;
  await quranSelfLockNative.disable();
}

/** Sign-out: the next person on this phone must not inherit the lock. Fire-and-forget. */
export function clearSelfLockLocal(): void {
  try {
    void quranSelfLockNative.clearAll();
  } catch {
    // Module missing: nothing to clear.
  }
  void setSelfLockOwner(null);
}
