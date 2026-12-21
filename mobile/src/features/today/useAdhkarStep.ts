import { copy } from '../../copy';
import { router } from '../../navigation/router';
import type { DailyPortionState } from '../../api/types';
import { dateInTimeZone } from '../../api/dates';
import type { PrayerTimesByName } from '../prayer/times';
import { useOwnPrayer } from '../adhkar/useAdhkarCard';
import { adhkarStepState, type AdhkarStepSlot } from './adhkarStep';

/** The step is part of the day when the Learner added it, or the parent's Quran Lock waits for it. */
export const adhkarStepWanted = (state: DailyPortionState | undefined, lockRequires: boolean) =>
  !!state && (!!state.settings?.includeAdhkar || lockRequires);

export interface AdhkarStepModel {
  slot: AdhkarStepSlot;
  /** "Morning adhkar", or "Morning adhkar done". */
  title: string;
  /** "Today", "Later today" or "Tomorrow". */
  subtitle: string;
  done: boolean;
  due: boolean;
  a11yLabel: string;
  open(): void;
}

/**
 * The day's adhkar step for prayer times given (null: none to go by). Null when the adhkar are not part
 * of the day (`adhkarStepWanted`). `adhkarMorning` and `adhkarEvening` are undefined in caches from
 * before they existed, and a cache from an earlier day holds that day's ticks: neither counts as done today.
 */
export function useAdhkarStepAt(
  state: DailyPortionState | undefined,
  times: PrayerTimesByName | null,
  now: Date,
  lockRequires = false,
): AdhkarStepModel | null {
  if (!state || !adhkarStepWanted(state, lockRequires)) return null;
  const fresh = state.today?.date === dateInTimeZone(state.settings?.timezone, now);
  const today = { adhkarMorning: fresh && !!state.today?.adhkarMorning, adhkarEvening: fresh && !!state.today?.adhkarEvening };
  const step = adhkarStepState(now, times, today);
  const name = step.slot === 'morning' ? copy.adhkar.morning : copy.adhkar.evening;
  const subtitle = step.tomorrow ? copy.adhkar.stepTomorrow : step.due ? copy.adhkar.stepToday : copy.adhkar.stepLater;
  return {
    slot: step.slot,
    title: step.done ? copy.adhkar.slotDone(name) : name,
    subtitle,
    done: step.done,
    due: step.due,
    a11yLabel: copy.adhkar.stepLabel(step.done ? copy.adhkar.slotDone(name) : name, subtitle),
    open: () => router.navigate(`/adhkar/27?slot=${step.slot}`),
  };
}

/** The step with the Learner's own prayer times. It can throw when prayer data is out of reach: callers sit under `PrayerGuard`. */
export function useAdhkarStep(state: DailyPortionState | undefined, lockRequires = false): AdhkarStepModel | null {
  const { times, now } = useOwnPrayer();
  return useAdhkarStepAt(state, times, now, lockRequires);
}
