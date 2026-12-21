import type { DailyPortionInput, Goal } from '../../api/family';
import type { DailyPortionUnit, MemorizeUnit, PortionWays } from '../../api/types';
import type { ArabicLevel } from '../../state/welcome';

/** The three ways to start a day in the welcome: read, memorize, or either one. */
export type DayPreset = 'read' | 'memorize' | 'both';

/** A Daily Portion as the welcome sets it: how the day is completed, how much, and the adhkar switch. */
export interface DayChoice {
  ways: PortionWays;
  unit: DailyPortionUnit;
  amount: number;
  memorizeUnit: MemorizeUnit | null;
  memorizeAmount: number | null;
  includeAdhkar: boolean;
}

/** What each card promises. The server needs the memorize fields whenever the day can be memorized. */
export const dayChoiceFor = (preset: DayPreset, includeAdhkar: boolean): DayChoice => {
  if (preset === 'memorize') {
    return { ways: 'memorize', unit: 'ayahs', amount: 5, memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar };
  }
  if (preset === 'both') {
    return { ways: 'either', unit: 'pages', amount: 1, memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar };
  }
  return { ways: 'read', unit: 'pages', amount: 1, memorizeUnit: null, memorizeAmount: null, includeAdhkar };
};

/** The body of the Daily Portion save for a day choice. */
export const dayInput = (choice: DayChoice, timezone: string): DailyPortionInput => ({
  unit: choice.unit,
  amount: choice.amount,
  reminderTime: null,
  timezone,
  ways: choice.ways,
  ...(choice.memorizeUnit ? { memorizeUnit: choice.memorizeUnit } : {}),
  ...(choice.memorizeAmount != null ? { memorizeAmount: choice.memorizeAmount } : {}),
  includeAdhkar: choice.includeAdhkar,
});

/** A new Learner's goal, from the day they chose and how well they read: letters first, then the day. */
export const goalFor = (preset: DayPreset | null, level: ArabicLevel | null): Goal => {
  if (level === 'beginner') return 'learn_to_read';
  if (preset === 'memorize' || preset === 'both') return 'memorize';
  return 'daily_reading';
};
