import type { PrayerTimesByName } from '../prayer/times';

export type AdhkarStepSlot = 'morning' | 'evening';

export interface AdhkarStep {
  slot: AdhkarStepSlot;
  /** The slot's window is open now. */
  due: boolean;
  /** This slot is marked for today. Tomorrow's morning is never done. */
  done: boolean;
  /** After Isha, with an adhkar already done today, the step shows the next morning's adhkar. */
  tomorrow: boolean;
}

/** The prayer times that fence the two slots. They are real moments (see `readPrayer`). */
export type AdhkarStepTimes = Pick<PrayerTimesByName, 'Fajr' | 'Dhuhr' | 'Asr' | 'Isha'>;

/**
 * Which adhkar the day's step shows. Morning is due from Fajr until Dhuhr, evening from Asr until Isha.
 * Between Dhuhr and Asr the evening adhkar show as coming, before Fajr the morning ones do, and after
 * Isha the step moves on to tomorrow's morning, unless nothing is done today yet: then it stays on
 * tonight's evening adhkar, due. With no prayer times, the clock decides: morning
 * before 12:00, evening from 12:00.
 */
export function adhkarStepState(
  now: Date,
  times: AdhkarStepTimes | null,
  today: { adhkarMorning: boolean; adhkarEvening: boolean },
): AdhkarStep {
  const marked = (slot: AdhkarStepSlot) => (slot === 'morning' ? today.adhkarMorning : today.adhkarEvening);
  const step = (slot: AdhkarStepSlot, due: boolean): AdhkarStep => ({ slot, due, done: marked(slot), tomorrow: false });
  if (!times) return step(now.getHours() < 12 ? 'morning' : 'evening', true);
  const t = now.getTime();
  if (t < times.Fajr.getTime()) return step('morning', false);
  if (t < times.Dhuhr.getTime()) return step('morning', true);
  if (t < times.Asr.getTime()) return step('evening', false);
  if (t < times.Isha.getTime()) return step('evening', true);
  // After Isha, with neither half done today, tonight's evening adhkar are still there to do (the
  // lock runs until midnight). Once one is done, the row looks ahead to tomorrow's morning.
  if (!today.adhkarMorning && !today.adhkarEvening) return step('evening', true);
  return { slot: 'morning', due: false, done: false, tomorrow: true };
}
