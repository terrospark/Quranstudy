// Quran Lock self-lock on iPhone: the rules that decide whether chosen apps are
// blocked right now, and how the limited early unlock works.
//
// Mirrored in Swift by modules/quran-lock/ios/Shared/LockRules.swift, which runs
// in the app and in the Screen Time extensions. Both must pass every case in
// modules/quran-lock/ios/Shared/lock-rules-cases.json; change that file first.
//
// All of this is local to the phone (ADR 0026): nothing here is sent anywhere.

/** How long an early unlock opens the apps. */
export const EARLY_UNLOCK_MS = 15 * 60_000;
/** How long the Learner waits between the first and second tap. */
export const EARLY_WAIT_MS = 30_000;
/** A wait older than this starts over. */
export const EARLY_WAIT_EXPIRES_MS = 10 * 60_000;
/** Early unlocks allowed per day. */
export const EARLY_UNLOCKS_PER_DAY = 3;
/** Child mode: with no successful sync for this long the phone stops blocking (ADR 0001, fail open). */
export const FAIL_OPEN_AFTER_MS = 86_400_000;

/**
 * The latest Lock Start Time, minutes after midnight. The lock window runs to 23:59 and Screen Time
 * needs at least 15 minutes, so a start after 23:00 would never engage.
 */
export const LATEST_START_MINUTES = 23 * 60;

/** A start time held to 00:00 to 23:00 (whole minutes). */
export function clampStartMinutes(minutes: number): number {
  return Math.min(LATEST_START_MINUTES, Math.max(0, Math.round(minutes)));
}

export interface SelfLockState {
  enabled: boolean;
  /** Lock Start Time, minutes after local midnight. */
  startMinutes: number;
  /** yyyy-mm-dd of the last day the Daily Portion was finished. */
  doneDate: string | null;
  /** The day `unlocksUsed` belongs to. */
  unlocksDate: string | null;
  unlocksUsed: number;
  /** When the first early-unlock tap was made, if a wait is running. */
  waitStartedMs: number | null;
  /** Apps stay open until this time after an early unlock. */
  earlyUntilMs: number | null;
  /** 'child' = the Parent's rules, copied from the server (ADR 0027). Absent = 'self'. */
  mode?: 'self' | 'child';
  /** Child mode: a Parent Override keeps the apps open until this time. */
  openUntilMs?: number | null;
  /** Child mode: when the rules were last fetched from the server; null = never. */
  lastSyncMs?: number | null;
}

/** Phone-local now: epoch ms, yyyy-mm-dd, minutes after midnight. */
export interface Now {
  ms: number;
  dateKey: string;
  minutes: number;
}

export type EarlyTap = 'started_wait' | 'still_waiting' | 'unlocked' | 'none_left';

export function shouldShield(s: SelfLockState, now: Now): boolean {
  if (s.mode === 'child') {
    if (!s.enabled) return false;
    if (now.minutes < s.startMinutes) return false;
    if (s.doneDate === now.dateKey) return false;
    if (s.openUntilMs != null && s.openUntilMs > now.ms) return false;
    if (s.lastSyncMs == null || now.ms - s.lastSyncMs >= FAIL_OPEN_AFTER_MS) return false;
    return true;
  }
  if (!s.enabled) return false;
  if (now.minutes < s.startMinutes) return false;
  if (s.doneDate === now.dateKey) return false;
  if (s.earlyUntilMs !== null && s.earlyUntilMs > now.ms) return false;
  return true;
}

function usedToday(s: SelfLockState, now: Now): number {
  return s.unlocksDate === now.dateKey ? s.unlocksUsed : 0;
}

export function unlocksLeft(s: SelfLockState, now: Now): number {
  if (s.mode === 'child') return 0;
  return Math.max(0, EARLY_UNLOCKS_PER_DAY - usedToday(s, now));
}

export function tapEarlyUnlock(s: SelfLockState, now: Now): { state: SelfLockState; result: EarlyTap } {
  if (s.mode === 'child') return { state: s, result: 'none_left' };
  const today: SelfLockState = { ...s, unlocksDate: now.dateKey, unlocksUsed: usedToday(s, now) };
  if (today.unlocksUsed >= EARLY_UNLOCKS_PER_DAY) {
    return { state: { ...today, waitStartedMs: null }, result: 'none_left' };
  }
  const started = today.waitStartedMs;
  if (started === null || now.ms - started > EARLY_WAIT_EXPIRES_MS || now.ms < started) {
    return { state: { ...today, waitStartedMs: now.ms }, result: 'started_wait' };
  }
  if (now.ms - started < EARLY_WAIT_MS) {
    return { state: today, result: 'still_waiting' };
  }
  return {
    state: {
      ...today,
      unlocksUsed: today.unlocksUsed + 1,
      waitStartedMs: null,
      earlyUntilMs: now.ms + EARLY_UNLOCK_MS,
    },
    result: 'unlocked',
  };
}

/**
 * Child mode: the next moment the answer of `shouldShield` can change by itself without a new
 * sync (a Parent Override ends, or the 24 hours without a sync run out). `null` when there is none.
 */
export function nextWakeMs(s: SelfLockState, now: Now): number | null {
  if (s.mode !== 'child' || !s.enabled) return null;
  const candidates: number[] = [];
  if (s.openUntilMs != null && s.openUntilMs > now.ms) candidates.push(s.openUntilMs);
  if (s.lastSyncMs != null && s.lastSyncMs + FAIL_OPEN_AFTER_MS > now.ms) {
    candidates.push(s.lastSyncMs + FAIL_OPEN_AFTER_MS);
  }
  return candidates.length === 0 ? null : Math.min(...candidates);
}
