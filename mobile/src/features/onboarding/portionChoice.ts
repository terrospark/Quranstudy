import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DailyPortionUnit, MemorizeUnit, PortionWays } from '../../api/types';
import type { DayChoice } from './dayChoice';

export interface PortionChoice {
  unit: DailyPortionUnit;
  amount: number;
}

/** The same ceilings as the Daily Portion screen. */
export const PORTION_MAX: Record<DailyPortionUnit, number> = { ayahs: 300, pages: 40, juz: 30, minutes: 120 };
/** Where each unit starts when it is picked. */
export const PORTION_START: Record<DailyPortionUnit, number> = { ayahs: 5, pages: 1, juz: 1, minutes: 10 };
export const PORTION_STEP: Record<DailyPortionUnit, number> = { ayahs: 1, pages: 1, juz: 1, minutes: 5 };
export const PORTION_DEFAULT: PortionChoice = { unit: 'ayahs', amount: PORTION_START.ayahs };

const UNITS: readonly DailyPortionUnit[] = ['ayahs', 'pages', 'juz', 'minutes'];

export const clampPortion = (unit: DailyPortionUnit, amount: number) =>
  Math.min(PORTION_MAX[unit], Math.max(1, Math.round(amount)));

/** One step up or down, never past the unit's limits. */
export const stepPortion = ({ unit, amount }: PortionChoice, direction: 1 | -1): PortionChoice => ({
  unit,
  amount: clampPortion(unit, amount + direction * PORTION_STEP[unit]),
});

const WAYS: readonly PortionWays[] = ['read', 'memorize', 'either'];
const MEMORIZE_UNITS: readonly MemorizeUnit[] = ['ayahs', 'pages'];

/** A saved or given value as a day choice, or null. A version 1 save (just unit and amount) is a reading day. */
const valid = (v: unknown): DayChoice | null => {
  const c = v as Partial<DayChoice> | null | undefined;
  if (!c || !UNITS.includes(c.unit as DailyPortionUnit) || typeof c.amount !== 'number' || !Number.isFinite(c.amount)) return null;
  const unit = c.unit as DailyPortionUnit;
  const amount = clampPortion(unit, c.amount);
  const includeAdhkar = c.includeAdhkar === true;
  const ways: PortionWays = c.ways === undefined ? 'read' : (c.ways as PortionWays);
  if (!WAYS.includes(ways)) return null;
  if (ways === 'read') return { ways, unit, amount, memorizeUnit: null, memorizeAmount: null, includeAdhkar };
  // A day that can be memorized needs a memorize amount, or the server turns the save down.
  const memorizeUnit = MEMORIZE_UNITS.includes(c.memorizeUnit as MemorizeUnit) ? (c.memorizeUnit as MemorizeUnit) : 'ayahs';
  const memorizeAmount =
    typeof c.memorizeAmount === 'number' && Number.isFinite(c.memorizeAmount) && c.memorizeAmount >= 1 ? Math.round(c.memorizeAmount) : 3;
  return { ways, unit, amount, memorizeUnit, memorizeAmount, includeAdhkar };
};

interface PortionChoiceState {
  /**
   * The day picked in the welcome. A Daily Portion lives on the account, so it waits here until
   * the Learner's own settings are known, then is saved once, unless the account already has settings.
   */
  pending: DayChoice | null;
  setPending: (choice: DayChoice | null) => void;
}

export const usePortionChoice = create<PortionChoiceState>()(
  persist(
    (set) => ({
      pending: null,
      setPending: (choice) => set({ pending: choice ? valid(choice) : null }),
    }),
    {
      name: 'jariya.onboarding.portion',
      storage: createJSONStorage(() => AsyncStorage),
      // 2: the pending value is a whole day choice. A version 1 value was a unit and an amount to read.
      version: 2,
      migrate: (persisted) => ({ pending: valid((persisted as { pending?: unknown } | null)?.pending) }),
      merge: (persisted, current) => ({ ...current, pending: valid((persisted as { pending?: unknown } | null)?.pending) }),
    },
  ),
);
