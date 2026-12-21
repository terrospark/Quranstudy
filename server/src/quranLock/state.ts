// Pure Quran Lock state computation. No DB, no clock reads: everything is passed in.
// Local-time maths uses Intl.DateTimeFormat only, so the day boundary follows the Learner's
// IANA timezone (including DST) with no extra dependency.

export const MAX_OVERRIDE_MINUTES = 240;
export const FAIL_OPEN_AFTER_MS = 86_400_000;

export interface LockInputs {
  enabled: boolean;
  lockStartTime: string; // 'HH:MM', local to `timezone`
  timezone: string; // IANA, from daily_portion_settings
  now: Date;
  completedToday: boolean; // daily_portion_days.completed for the local date
  goalCompletable: boolean; // settings exist and unit !== 'minutes'
  overrideUntil: Date | null;
}

export interface LockState {
  locked: boolean;
  localDate: string; // 'YYYY-MM-DD'
  lockFromMs: number; // UTC ms of today's Lock Start Time
  lockUntilMs: number; // UTC ms of next local midnight
  unlockedUntilMs: number | null; // override expiry if active, else null
}

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timezone: string): Intl.DateTimeFormat {
  let f = formatters.get(timezone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timezone, f);
  }
  return f;
}

/** The wall-clock reading in `timezone` at the UTC instant `ms`. */
function wallAt(ms: number, timezone: string): Wall {
  const parts: Record<string, number> = {};
  for (const p of formatterFor(timezone).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    hour: parts.hour! % 24,
    minute: parts.minute!,
    second: parts.second!,
  };
}

/** Offset (local minus UTC) in ms of `timezone` at the UTC instant `ms`. */
function offsetAt(ms: number, timezone: string): number {
  const w = wallAt(ms, timezone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * The UTC instant at which the clocks in `timezone` read the given wall time. Iterates on the
 * offset so it is right across DST changes; for a wall time that does not exist (spring-forward
 * gap) it returns the instant just after the gap.
 */
function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string,
): number {
  const naive = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = naive - offsetAt(naive, timezone);
  for (let i = 0; i < 3; i++) {
    const next = naive - offsetAt(guess, timezone);
    if (next === guess) break;
    guess = next;
  }
  return guess;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function parseHm(hm: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm);
  if (!m) throw new Error(`Invalid lock start time: ${hm}`);
  return [Number(m[1]), Number(m[2])];
}

export function computeLockState(i: LockInputs): LockState {
  const nowMs = i.now.getTime();
  const w = wallAt(nowMs, i.timezone);
  const localDate = `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;

  const [h, m] = parseHm(i.lockStartTime);
  const lockFromMs = zonedToUtc(w.year, w.month, w.day, h, m, i.timezone);

  // Next local midnight: roll the calendar date forward (Date.UTC normalises month ends), then
  // resolve 00:00 of that date in the zone.
  const next = new Date(Date.UTC(w.year, w.month - 1, w.day + 1));
  const lockUntilMs = zonedToUtc(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    0,
    0,
    i.timezone,
  );

  const overrideActive = i.overrideUntil !== null && nowMs < i.overrideUntil.getTime();
  const locked =
    i.enabled &&
    i.goalCompletable &&
    !i.completedToday &&
    !overrideActive &&
    lockFromMs <= nowMs &&
    nowMs < lockUntilMs;

  return {
    locked,
    localDate,
    lockFromMs,
    lockUntilMs,
    unlockedUntilMs: overrideActive ? i.overrideUntil!.getTime() : null,
  };
}

/** True when the phone has not checked in for 24h or more (or never): the lock then fails open. */
/**
 * Whether a Daily Portion can be finished, so that finishing it can open the lock: memorizing can
 * always be finished, reading only when it is counted in ayahs, pages or juz (not minutes).
 */
export const isGoalCompletable = (
  goal: { unit: string; ways: string } | null | undefined,
): boolean => !!goal && (goal.ways !== 'read' || ['ayahs', 'pages', 'juz'].includes(goal.unit));

/**
 * Whether a day's record opens the lock: the Daily Portion is finished and, when the Parent asked
 * for "Adhkar counts too", at least one of the morning or evening adhkar is done as well. The server
 * does not know prayer times, so either slot will do. Every place that decides "done today" for a
 * lock goes through this.
 */
export const dayCountsForLock = (
  day: { completed: boolean; adhkar_morning: boolean; adhkar_evening: boolean } | undefined,
  requireAdhkar: boolean,
): boolean => !!day?.completed && (!requireAdhkar || day.adhkar_morning || day.adhkar_evening);

export const isStale = (lastCheckinAt: Date | null, now: Date): boolean =>
  lastCheckinAt === null || now.getTime() - lastCheckinAt.getTime() >= FAIL_OPEN_AFTER_MS;
