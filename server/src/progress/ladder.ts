import { addDays } from './dates.js';

/** Days until a word is asked again, by streak (1, 2, 3, 4, 5 or more right answers in a row). */
export const WORD_INTERVALS = [1, 3, 7, 14, 30] as const;
/** Right answers in a row that make a word mastered. */
export const MASTERED_AT = 3;

export type WordState = 'learning' | 'mastered';
export interface WordSchedule {
  state: WordState;
  streak: number;
  due_on: string;
}

/**
 * One quiz answer moves a word along the ladder: right lengthens the streak and the gap; wrong
 * resets both and the word is asked again tomorrow.
 */
export function applyWordAnswer(
  prev: { streak: number } | null,
  correct: boolean,
  today: string,
): WordSchedule {
  const streak = correct ? (prev?.streak ?? 0) + 1 : 0;
  const gap = WORD_INTERVALS[Math.min(Math.max(streak, 1), WORD_INTERVALS.length) - 1]!;
  return {
    state: streak >= MASTERED_AT ? 'mastered' : 'learning',
    streak,
    due_on: addDays(today, gap),
  };
}
