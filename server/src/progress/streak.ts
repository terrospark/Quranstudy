import { addDays } from './dates.js';

/** After a forgiven day, this many completed days are needed before another is forgiven. */
export const GRACE_COOLDOWN_DAYS = 7;

export interface Streak {
  current: number;
  longest: number;
  lastCompleted: string | null;
  /** The most recent forgiven day within the current streak. */
  graceUsedOn: string | null;
  /** Whether missing tomorrow would be forgiven. */
  graceAvailable: boolean;
}

/**
 * Forgiving streak: a single missed day does not break the streak (it is simply not counted),
 * but two missed days in a row do. After a forgiven day, another one is only forgiven after
 * GRACE_COOLDOWN_DAYS completed days. Today is never counted as missed: the day is not over.
 *
 * @param completedDates local calendar dates ('YYYY-MM-DD') on which the daily portion was completed
 * @param today the learner's local date
 */
export function computeStreak(completedDates: readonly string[], today: string): Streak {
  const done = new Set(completedDates.filter((x) => x <= today));
  const sorted = [...done].sort();
  let current = 0;
  let longest = 0;
  let graceUsedOn: string | null = null;
  let sinceGrace = Infinity; // completed days since the last forgiven day
  let missedRun = 0;

  if (sorted.length > 0) {
    for (let day = sorted[0]!; day <= today; day = addDays(day, 1)) {
      if (done.has(day)) {
        current += 1;
        sinceGrace += 1;
        missedRun = 0;
        longest = Math.max(longest, current);
      } else if (day === today) {
        break;
      } else {
        missedRun += 1;
        if (missedRun === 1 && current > 0 && sinceGrace >= GRACE_COOLDOWN_DAYS) {
          graceUsedOn = day;
          sinceGrace = 0;
        } else {
          current = 0;
          graceUsedOn = null;
          sinceGrace = Infinity;
        }
      }
    }
  }

  return {
    current,
    longest,
    lastCompleted: sorted.at(-1) ?? null,
    graceUsedOn,
    graceAvailable: sinceGrace >= GRACE_COOLDOWN_DAYS,
  };
}
