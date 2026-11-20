/**
 * Revision workload management (spec algo.txt:301-345).
 *
 * Pure logic: no DB, clock or Quranic data. The new-word allowance falls as the
 * outstanding due-review backlog grows, so a user with 40 overdue words is not
 * handed five more new words simply because the daily schedule says so (:343).
 */

export interface WorkloadConfig {
  newWordsPerDay: number; // preferred — default 5 (:309)
  maxNewWords: number; // default 10 (:313)
  maxVocabularyReviews: number; // default 30 (:317)
  minNewWords: number; // default 0 (:321)
}

export const DEFAULT_WORKLOAD: WorkloadConfig = {
  newWordsPerDay: 5,
  maxNewWords: 10,
  maxVocabularyReviews: 30,
  minNewWords: 0,
};

/** Number of due reviews to show in one sitting (spec :317, :345 — gradual, never forced). */
export function dueQueueCap(dueReviews: number, config: WorkloadConfig = DEFAULT_WORKLOAD): number {
  return Math.max(0, Math.min(dueReviews, config.maxVocabularyReviews));
}

/**
 * Backlog bands as a fraction of the configured review maximum, so changing
 * `maximum_reviews` in the versioned config shifts the thresholds with it.
 * Defaults reproduce the spec's 30 → 20 / 10 bands (:333-341).
 */
export function backlogBands(config: WorkloadConfig): { high: number; medium: number } {
  return {
    high: Math.floor((config.maxVocabularyReviews * 2) / 3),
    medium: Math.floor(config.maxVocabularyReviews / 3),
  };
}

/**
 * New-word allowance derived from the due-review backlog (spec :331-343).
 * Thresholds are applied in order so the tightest band wins, then the result is
 * clamped to the configured min/max and to a non-negative integer.
 */
export function calculateNewWordLimit(
  dueReviews: number,
  preferredNewWordsPerDay: number,
  config: WorkloadConfig = DEFAULT_WORKLOAD,
): number {
  const bands = backlogBands(config);
  let allowance: number;
  if (dueReviews > config.maxVocabularyReviews) allowance = 0;
  else if (dueReviews > bands.high) allowance = 2;
  else if (dueReviews > bands.medium) allowance = 3;
  else allowance = preferredNewWordsPerDay;

  // Never exceed the hard maximum, never go below the configured minimum, and
  // never invent a negative or fractional word count.
  allowance = Math.max(config.minNewWords, Math.min(config.maxNewWords, allowance));
  return Math.max(0, Math.floor(allowance));
}
