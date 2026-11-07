import { addDays } from './dates.js';

/** Days until the next review for boxes 1..6 (simple Leitner system). */
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60] as const;

export type AyahStatus = 'new' | 'learning' | 'memorized';
export interface Schedule {
  box: number;
  next_review_on: string | null;
}

export function applyStatus(status: AyahStatus, today: string): Schedule {
  if (status !== 'memorized') return { box: 0, next_review_on: null };
  return { box: 1, next_review_on: addDays(today, REVIEW_INTERVALS[0]) };
}

export function applyReview(box: number, result: 'good' | 'hard', today: string): Schedule {
  const next = result === 'good' ? Math.min(Math.max(box, 0) + 1, REVIEW_INTERVALS.length) : 1;
  return { box: next, next_review_on: addDays(today, REVIEW_INTERVALS[next - 1]!) };
}
