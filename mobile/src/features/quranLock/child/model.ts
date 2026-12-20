// The child lock's pure parts: reading the server's answer and deciding what the phone does
// with it. No React Native imports, so it is easy to test and safe anywhere.
import { TIME_RE } from '../../../api/quranLock';
import type { ScreenTimeAuthorization } from '../../../native/quranSelfLock';

/** GET /v1/learners/:id/quran-lock/state?platform=ios, the fields the phone uses. */
export interface ChildLockServerState {
  enabled: boolean;
  locked: boolean;
  lockFromMs: number;
  lockUntilMs: number;
  unlockedUntilMs: number | null;
  serverNowMs: number;
  reason: 'moved' | null;
  /** 'HH:MM', 24-hour, in the Learner's portion time zone. */
  lockStartTime: string;
  doneToday: boolean;
  /** False when the Daily Portion cannot be completed (minutes, or none): the phone must not shield. Missing = true. */
  goalReady: boolean;
  /** The Learner's day ('YYYY-MM-DD') in the Daily Portion time zone, which `doneToday` is about; null = not said. */
  today: string | null;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Never throws; null when a required field is missing or wrong. */
export function parseChildLockState(raw: unknown): ChildLockServerState | null {
  if (!isObj(raw)) return null;
  const { enabled, locked, lockFromMs, lockUntilMs, unlockedUntilMs, serverNowMs, reason, lockStartTime, doneToday, goalReady, today } = raw;
  if (typeof enabled !== 'boolean' || typeof locked !== 'boolean' || typeof doneToday !== 'boolean') return null;
  if (!num(lockFromMs) || !num(lockUntilMs) || !num(serverNowMs)) return null;
  if (typeof lockStartTime !== 'string' || !TIME_RE.test(lockStartTime)) return null;
  if (unlockedUntilMs !== null && unlockedUntilMs !== undefined && !num(unlockedUntilMs)) return null;
  return {
    enabled,
    locked,
    lockFromMs,
    lockUntilMs,
    unlockedUntilMs: num(unlockedUntilMs) ? unlockedUntilMs : null,
    serverNowMs,
    reason: reason === 'moved' ? 'moved' : null,
    lockStartTime,
    doneToday,
    goalReady: goalReady !== false,
    today: typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : null,
  };
}

/** 'HH:MM' → minutes after midnight. */
export function startMinutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * When a Parent Override ends on the phone's own clock: now plus what the server says is left
 * (its end minus its now), so a phone with the wrong time still gets the right length.
 */
export function localOverrideEndMs(unlockedUntilMs: number | null, serverNowMs: number, localNowMs: number): number | null {
  if (unlockedUntilMs === null) return null;
  const remaining = unlockedUntilMs - serverNowMs;
  return remaining > 0 ? localNowMs + remaining : null;
}

export type SyncPlan =
  | { kind: 'let_go' }
  | { kind: 'off' }
  | { kind: 'on'; startMinutes: number; openUntilMs: number | null; doneToday: boolean; reportRevoked: boolean };

export function planChildSync(i: {
  server: ChildLockServerState;
  authorization: ScreenTimeAuthorization;
  nativeDoneToday: boolean;
  alreadyReportedRevoked: boolean;
  localNowMs: number;
  /** The phone's own date key ('YYYY-MM-DD'). */
  localDateKey: string;
}): SyncPlan {
  const { server } = i;
  if (server.reason === 'moved') return { kind: 'let_go' };
  if (!server.enabled) return { kind: 'off' };
  // Nothing can mark a minutes goal (or no goal) done, so the phone must never shield for it. The
  // app choice and the permission stay, exactly as when the Parent turns the lock off.
  if (!server.goalReady) return { kind: 'off' };
  return {
    kind: 'on',
    startMinutes: startMinutesOf(server.lockStartTime),
    openUntilMs: localOverrideEndMs(server.unlockedUntilMs, server.serverNowMs, i.localNowMs),
    // The server's `doneToday` is about its own `today` (the Daily Portion's time zone): it counts
    // only when that is the phone's date too. The mark made on the phone stays either way.
    doneToday: (server.today === i.localDateKey && server.doneToday) || i.nativeDoneToday,
    reportRevoked: i.authorization !== 'approved' && !i.alreadyReportedRevoked,
  };
}
