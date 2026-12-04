import type { PrayerDay } from '../prayer/schedule';
import type { LearnerReminders, ReminderAnchor } from './prefs';

/** Due Review items for one day: everything, and how many of those are Hifz. */
export type DueCount = { total: number; hifz: number };

export type PlanInput = {
  now: Date;
  prefs: LearnerReminders;
  /** From prayerDays(…, now, 7); index 0 is today. */
  prayerDays: PrayerDay[];
  /** null while unknown: nothing is planned for today until the portion state has loaded. */
  portionDoneToday: boolean | null;
  /** Due Review items today and tomorrow; null = unknown → no review reminder that day. */
  due: { today: DueCount | null; tomorrow: DueCount | null };
  /** The Learner has a Daily Portion set (state.settings != null). */
  hasPortion: boolean;
};

export type PlannedReminder =
  | { kind: 'portion'; fireAt: Date; catchUp: boolean }
  | { kind: 'review'; fireAt: Date; due: number; hifzFirst: boolean };

export const PORTION_DAYS = 7;
export const REVIEW_DAYS = 2;

/** The instant an anchor falls on for one day; device-local wall time for 'time'. */
export function fireAt(anchor: ReminderAnchor, day: PrayerDay): Date {
  if (anchor.kind === 'prayer') return new Date(day.times[anchor.prayer].getTime() + anchor.after * 60_000);
  const [y, m, d] = day.date.split('-').map(Number);
  const [hh, mm] = anchor.time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

export function planReminders(input: PlanInput): PlannedReminder[] {
  const { now, prefs, prayerDays, portionDoneToday, due, hasPortion } = input;
  const planned: PlannedReminder[] = [];

  if (prefs.portion.enabled && hasPortion) {
    for (let offset = 0; offset < Math.min(PORTION_DAYS, prayerDays.length); offset += 1) {
      if (offset === 0 && portionDoneToday !== false) continue;
      const at = fireAt(prefs.portion.anchor, prayerDays[offset]);
      if (at <= now) continue;
      planned.push({ kind: 'portion', fireAt: at, catchUp: offset >= 2 });
    }
  }

  if (prefs.review.enabled) {
    const counts = [due.today, due.tomorrow];
    for (let offset = 0; offset < Math.min(REVIEW_DAYS, prayerDays.length); offset += 1) {
      const count = counts[offset];
      if (!count || count.total <= 0) continue;
      const at = fireAt(prefs.review.anchor, prayerDays[offset]);
      if (at <= now) continue;
      planned.push({ kind: 'review', fireAt: at, due: count.total, hifzFirst: count.hifz > 0 });
    }
  }

  return planned.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
