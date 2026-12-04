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

const DAY_MS = 86_400_000;

/** Whole device-local calendar days from `now`'s day to `at`'s day (0 = today). */
function localDayDelta(at: Date, now: Date): number {
  const a = Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());
  const n = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - n) / DAY_MS);
}

/**
 * One slot per device-local day in 0..days-1, as { delta, at }. The prayer city's days can be indexed
 * differently from the device calendar, so the day comes from where the instant falls on the device
 * clock. A 'time' anchor is built from the device's own calendar, not from the city's dates.
 */
function slotsFor(anchor: ReminderAnchor, prayerDays: PrayerDay[], now: Date, days: number) {
  const slots = new Map<number, Date>();
  if (anchor.kind === 'time') {
    const [hh, mm] = anchor.time.split(':').map(Number);
    for (let delta = 0; delta < days; delta += 1) {
      slots.set(delta, new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, hh, mm));
    }
  } else {
    for (const day of prayerDays) {
      const at = fireAt(anchor, day);
      if (Number.isNaN(at.getTime())) continue;
      const delta = localDayDelta(at, now);
      if (delta >= 0 && delta < days && !slots.has(delta)) slots.set(delta, at);
    }
  }
  return [...slots].filter(([, at]) => !Number.isNaN(at.getTime()) && at > now);
}

export function planReminders(input: PlanInput): PlannedReminder[] {
  const { now, prefs, prayerDays, portionDoneToday, due, hasPortion } = input;
  const planned: PlannedReminder[] = [];

  if (prefs.portion.enabled && hasPortion) {
    for (const [delta, at] of slotsFor(prefs.portion.anchor, prayerDays, now, PORTION_DAYS)) {
      if (delta === 0 && portionDoneToday !== false) continue;
      planned.push({ kind: 'portion', fireAt: at, catchUp: delta >= 2 });
    }
  }

  if (prefs.review.enabled) {
    const counts = [due.today, due.tomorrow];
    for (const [delta, at] of slotsFor(prefs.review.anchor, prayerDays, now, REVIEW_DAYS)) {
      const count = counts[delta];
      if (!count || count.total <= 0) continue;
      planned.push({ kind: 'review', fireAt: at, due: count.total, hifzFirst: count.hifz > 0 });
    }
  }

  return planned.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
