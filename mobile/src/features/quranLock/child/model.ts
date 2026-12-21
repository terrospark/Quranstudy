// The child lock's pure parts: reading the server's answer and deciding what the phone does
// with it. No React Native imports, so it is easy to test and safe anywhere.
import { dateInTimeZone } from '../../../api/dates';
import { TIME_RE } from '../../../api/quranLock';
import type { ScreenTimeAuthorization } from '../../../native/quranSelfLock';
import { clampStartMinutes } from '../self/rules';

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
  /** The IANA zone `lockStartTime` and `today` are in (the Daily Portion's); null = not said, read as the phone's own. */
  timezone: string | null;
  doneToday: boolean;
  /** False when the Daily Portion cannot be completed (minutes, or none): the phone must not shield. Missing = true. */
  goalReady: boolean;
  /** A Parent asked that adhkar count too: `doneToday` then needs the portion and the adhkar. Missing = false. */
  requireAdhkar: boolean;
  /** At least one of today's adhkar is done (false whenever the goal cannot be completed). Missing = false. */
  adhkarDone: boolean;
  /** The Learner's day ('YYYY-MM-DD') in the Daily Portion time zone, which `doneToday` is about; null = not said. */
  today: string | null;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Never throws; null when a required field is missing or wrong. */
export function parseChildLockState(raw: unknown): ChildLockServerState | null {
  if (!isObj(raw)) return null;
  const { enabled, locked, lockFromMs, lockUntilMs, unlockedUntilMs, serverNowMs, reason, lockStartTime, timezone, doneToday, goalReady, requireAdhkar, adhkarDone, today } = raw;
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
    timezone: typeof timezone === 'string' && timezone !== '' ? timezone : null,
    doneToday,
    goalReady: goalReady !== false,
    requireAdhkar: requireAdhkar === true,
    adhkarDone: adhkarDone === true,
    today: typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : null,
  };
}

/** 'HH:MM' → minutes after midnight. */
export function startMinutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Offset (zone wall clock minus UTC) in ms of an IANA zone at a UTC instant; throws on an unknown zone. */
function zoneOffsetMs(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wall - Math.floor(ms / 1000) * 1000;
}

/** The UTC instant at which the clocks in `timeZone` read `date` ('YYYY-MM-DD') at `minutes` past midnight. */
function zonedInstantMs(date: string, minutes: number, timeZone: string): number {
  const [y, mo, d] = date.split('-').map(Number);
  const naive = Date.UTC(y, mo - 1, d, 0, minutes);
  let guess = naive - zoneOffsetMs(naive, timeZone);
  for (let i = 0; i < 2; i++) guess = naive - zoneOffsetMs(guess, timeZone);
  return guess;
}

/**
 * The Lock Start Time on the phone's own clock, in minutes after the phone's midnight. The server
 * keeps it in the Daily Portion's time zone; the shield runs on the phone's clock, so the start of
 * today in that zone is converted. With no zone the time is used as it is. Held to the latest start
 * the lock can engage at.
 *
 * `phoneTimeZone` is for tests; leave it out to use the phone's zone. A time that lands on another
 * phone day (zones far apart) still becomes a time of day: the shield repeats daily.
 */
export function phoneStartMinutes(
  hhmm: string,
  timeZone: string | null,
  nowMs: number,
  phoneTimeZone?: string,
): number {
  const asIs = clampStartMinutes(startMinutesOf(hhmm));
  if (!timeZone) return asIs;
  try {
    const instant = zonedInstantMs(dateInTimeZone(timeZone, new Date(nowMs)), startMinutesOf(hhmm), timeZone);
    const phoneOffset = phoneTimeZone ? zoneOffsetMs(instant, phoneTimeZone) : -new Date(instant).getTimezoneOffset() * MINUTE_MS;
    const local = (((instant + phoneOffset) % DAY_MS) + DAY_MS) % DAY_MS;
    return clampStartMinutes(Math.floor(local / MINUTE_MS));
  } catch {
    return asIs;
  }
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
  /** For tests: the phone's IANA zone; the real phone zone when left out. */
  phoneTimeZone?: string;
}): SyncPlan {
  const { server } = i;
  if (server.reason === 'moved') return { kind: 'let_go' };
  if (!server.enabled) return { kind: 'off' };
  // Nothing can mark a minutes goal (or no goal) done, so the phone must never shield for it. The
  // app choice and the permission stay, exactly as when the Parent turns the lock off.
  if (!server.goalReady) return { kind: 'off' };
  return {
    kind: 'on',
    startMinutes: phoneStartMinutes(server.lockStartTime, server.timezone, i.localNowMs, i.phoneTimeZone),
    openUntilMs: localOverrideEndMs(server.unlockedUntilMs, server.serverNowMs, i.localNowMs),
    // The server's `doneToday` is about its own `today` (the Daily Portion's time zone): it counts
    // while that is still the day in that zone, which is how a day finished on another device opens
    // this phone even when the phone's date differs. With no zone said, the phone's date is the
    // measure. The mark made on the phone stays either way.
    doneToday: (server.today === serverDayNow(server, i) && server.doneToday) || i.nativeDoneToday,
    reportRevoked: i.authorization !== 'approved' && !i.alreadyReportedRevoked,
  };
}

/** The Learner's date now, in the Daily Portion's zone when the server said it, else the phone's. */
function serverDayNow(server: ChildLockServerState, i: { localNowMs: number; localDateKey: string }): string {
  return server.timezone ? dateInTimeZone(server.timezone, new Date(i.localNowMs)) : i.localDateKey;
}
