import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiError } from '../../api/client';
import { quranLockNative, type TamperType } from '../../native/quranLock';
import { drainOutbox } from '../../sync/drain';
import { currentUserId } from '../../sync/identity';
import { CACHE_KEY, TAMPER_KEY, clearQuranLockLocal } from './clearLocal';

// Past this long without a successful check-in the native guard fails open, so
// a dead phone or lost network can never lock a child out for good.
export const FAIL_OPEN_AFTER_MS = 86_400_000;
export const OPEN_APP_URI = 'jariya://today';

export { clearQuranLockLocal };

interface LockCache {
  learnerId: string;
  lockUntilMs: number;
}

interface DeviceState {
  enabled: boolean;
  locked: boolean;
  lockFromMs: number;
  lockUntilMs: number;
  unlockedUntilMs: number | null;
  serverNowMs: number;
  allowlist: { package: string }[];
  reason: string | null;
}

const TAMPER_TYPES: TamperType[] = ['usage_access_revoked', 'overlay_revoked', 'service_stopped'];

async function readCache(): Promise<LockCache | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LockCache>;
    if (typeof v.learnerId !== 'string' || typeof v.lockUntilMs !== 'number') return null;
    return { learnerId: v.learnerId, lockUntilMs: v.lockUntilMs };
  } catch {
    return null;
  }
}

async function writeCache(cache: LockCache | null): Promise<void> {
  try {
    if (cache) await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    else await AsyncStorage.removeItem(CACHE_KEY);
  } catch {
    // The cache only powers the local unlock shortcut; losing it is harmless.
  }
}

/** The learner this device is locked for, if Quran Lock is active here. */
export async function lockedLearnerId(): Promise<string | null> {
  return (await readCache())?.learnerId ?? null;
}

async function readPendingTamper(): Promise<TamperType[]> {
  try {
    const raw = await AsyncStorage.getItem(TAMPER_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((t): t is TamperType => TAMPER_TYPES.includes(t as TamperType)) : [];
  } catch {
    return [];
  }
}

async function writePendingTamper(list: TamperType[]): Promise<void> {
  try {
    if (list.length) await AsyncStorage.setItem(TAMPER_KEY, JSON.stringify(list));
    else await AsyncStorage.removeItem(TAMPER_KEY);
  } catch {
    // Best effort.
  }
}

/** Collect native tamper events (they are cleared natively once read), then try to report them. */
async function reportTamper(learnerId: string, canPost: boolean): Promise<void> {
  let fresh: TamperType[] = [];
  try {
    fresh = await quranLockNative.drainTamper();
  } catch {
    fresh = [];
  }
  const pending = [...(await readPendingTamper()), ...fresh];
  if (!pending.length) return;
  if (!canPost) {
    await writePendingTamper(pending);
    return;
  }
  const keep: TamperType[] = [];
  for (const type of pending) {
    try {
      await api(`/v1/learners/${learnerId}/quran-lock/tamper`, { method: 'POST', body: { type } });
    } catch (e) {
      // A 4xx (e.g. not_lock_device) will never succeed, so drop it. Anything
      // else (offline, 5xx) is retried on the next sync.
      const permanent = e instanceof ApiError && e.status >= 400 && e.status < 500;
      if (!permanent) keep.push(type);
    }
  }
  await writePendingTamper(keep);
}

/**
 * The server only reports unlockedUntilMs for parent overrides. A finished goal
 * arrives as locked:false with no unlock time, and the native guard has no
 * `locked` field, so inside the window turn that into an unlock until the window
 * ends. Otherwise a later sync would relock a child who already did their goal.
 */
function effectiveUnlockedUntil(state: DeviceState): number | null {
  const inWindow = state.lockFromMs <= state.serverNowMs && state.serverNowMs < state.lockUntilMs;
  if (state.locked === false && inWindow) {
    return Math.max(state.unlockedUntilMs ?? 0, state.lockUntilMs);
  }
  return state.unlockedUntilMs;
}

async function clearLock(): Promise<'cleared'> {
  try {
    await quranLockNative.clear();
  } finally {
    await writeCache(null);
  }
  return 'cleared';
}

/**
 * Pulls the server's lock state for this (child) device and pushes it to the
 * native guard. 'offline' means the last native config was left untouched.
 */
export async function syncQuranLock(
  learnerId: string,
  _now: () => number = Date.now,
): Promise<'applied' | 'cleared' | 'offline'> {
  if (!quranLockNative.isSupported()) return 'offline';

  // Pending "goal done" writes must reach the server first, or it would report
  // the child as still locked.
  try {
    const userId = await currentUserId();
    if (userId) await drainOutbox(userId);
  } catch {
    // Offline or auth trouble: fall through to the state request.
  }

  let state: DeviceState;
  try {
    state = await api<DeviceState>(`/v1/learners/${learnerId}/quran-lock/state`, {});
  } catch (e) {
    await reportTamper(learnerId, false);
    if (e instanceof ApiError && e.status === 401) return clearLock();
    return 'offline';
  }

  let result: 'applied' | 'cleared';
  if (!state.enabled || state.reason === 'moved') {
    result = await clearLock();
  } else {
    await quranLockNative.configure({
      enabled: true,
      lockFromMs: state.lockFromMs,
      lockUntilMs: state.lockUntilMs,
      unlockedUntilMs: effectiveUnlockedUntil(state),
      allowlist: state.allowlist.map((a) => a.package),
      lastCheckinMs: state.serverNowMs,
      failOpenAfterMs: FAIL_OPEN_AFTER_MS,
      openAppUri: OPEN_APP_URI,
    });
    await writeCache({ learnerId, lockUntilMs: state.lockUntilMs });
    result = 'applied';
  }
  await reportTamper(learnerId, true);
  return result;
}

/**
 * Local unlock for the rest of today's lock window once the goal is met. The
 * server reconciles on the next check-in (the done write is in the outbox).
 * Never throws and does nothing unless Quran Lock is active on this device.
 */
export async function unlockForToday(
  now: () => number = Date.now,
  forLearnerId?: string,
): Promise<void> {
  try {
    const cache = await readCache();
    if (!cache) return;
    if (forLearnerId && forLearnerId !== cache.learnerId) return;
    if (cache.lockUntilMs <= now()) return;
    await quranLockNative.unlockUntil(cache.lockUntilMs);
  } catch {
    // Never surface native problems into the mark-done flow.
  }
}
