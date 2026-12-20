import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { DailyPortionUnit } from '../../api/types';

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

const valid = (v: unknown): PortionChoice | null => {
  const c = v as Partial<PortionChoice> | null | undefined;
  if (!c || !UNITS.includes(c.unit as DailyPortionUnit) || typeof c.amount !== 'number' || !Number.isFinite(c.amount)) return null;
  return { unit: c.unit as DailyPortionUnit, amount: clampPortion(c.unit as DailyPortionUnit, c.amount) };
};

interface PortionChoiceState {
  /**
   * The daily portion picked in the welcome flow before there was a learner to save it to.
   * A Daily Portion lives on the account, so it waits here until one exists, then is saved once.
   */
  pending: PortionChoice | null;
  setPending: (choice: PortionChoice | null) => void;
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
      version: 1,
      merge: (persisted, current) => ({ ...current, pending: valid((persisted as { pending?: unknown } | null)?.pending) }),
    },
  ),
);
