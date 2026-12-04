/**
 * QHVLE Phase 5 — pure profile/analytics shaping (spec algo.txt:1019-1055, :141-142).
 *
 * The server owns all computation; the client only renders. Every metric is derived from
 * real stored data. When a learner has no data for a metric we return null ("not yet
 * assessed", spec :1409) rather than inventing a sample value. Consistency (C) and goal
 * completion (G) stay separate, never collapsed into a streak (:141-142).
 */

export type ProfileIdentity = {
  id: string;
  kind: 'self' | 'child';
  displayName: string;
  ageBand: string | null;
  level: string | null;
  goal: string | null;
  childMode: boolean;
  avatarKey: string | null;
  createdAt: string;
  timezone: string | null;
};

/** Forgiving streak (spec §4.3) — one missed day is pardoned, two break it. */
export type ProfileStreak = {
  current: number;
  longest: number;
  lastCompleted: string | null;
  graceAvailable: boolean;
};

/** One day of the 28-day activity window. */
export type ProfileActivityDay = {
  date: string;
  ayahsRead: number;
  seconds: number;
  sessions: number;
  targetMet: boolean;
  restDay: boolean;
  dailyPortionCompleted: boolean;
};

export type ProfileHifzChapter = { chapter: number; learning: number; memorized: number };
export type ProfileHifzJuz = { juz: number; learning: number; memorized: number };
export type ProfileTarget = {
  scope: 'juz' | 'surahs' | null;
  juz: number | null;
  fromChapter: number | null;
  toChapter: number | null;
  weeklyPace: number | null;
  memorizedInScope: number;
  thisWeek: number;
  paceStatus: 'on_pace' | 'behind' | null;
};
export type ProfileBadge = { badgeKey: string; awardedAt: string };
export type ProfileLesson = { lessonId: string; stars: number };
export type ProfilePlanSummary = {
  id: string;
  date: string;
  status: string;
  activitiesTotal: number;
  activitiesCompleted: number;
};
export type ProfileReflection = { from: string; to: string };

export type ProfileVocabulary = {
  introduced: number;
  learning: number;
  establishedMastered: number;
  total: number;
  due: number;
  stageCounts: Record<string, number>;
  /** Null dimensions mean "not yet assessed" (:1409). */
  dimensions: {
    recognition: number | null;
    meaning: number | null;
    context: number | null;
    retention: number | null;
  };
};

export type ProfileMetrics = {
  /** Reading frequency — qualifying (ayah-progress) days out of the 28-day window. */
  readingFrequency: number;
  /** Goal completion percentage G = target days / 28. */
  targetCompletion: number;
  /** Average active reading seconds per qualifying day; null when never read. */
  avgReadingSeconds: number | null;
  wordsIntroduced: number;
  wordsRetained: number;
  /** Correct / total exercise reviews; null when never reviewed. */
  recallAccuracy: number | null;
  /** Distinct days with a vocabulary review in the 28-day window. */
  reviewDays28: number;
  /** Average contextual-understanding score; null when never assessed. */
  contextualUnderstanding: number | null;
};

export interface ProfileMetricsInput {
  qualifyingDays28: number;
  goalCompletion28d: number;
  totalSeconds28d: number;
  wordsIntroduced: number;
  wordsRetained: number;
  correctReviews: number;
  totalReviews: number;
  reviewDays28: number;
  contextScores: number[];
}

function round(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function profileMetrics(input: ProfileMetricsInput): ProfileMetrics {
  const context = input.contextScores.filter((n) => Number.isFinite(n) && n > 0);
  return {
    readingFrequency: round(input.qualifyingDays28 / 28),
    targetCompletion: round(input.goalCompletion28d / 100),
    avgReadingSeconds:
      input.qualifyingDays28 > 0
        ? Math.round(input.totalSeconds28d / input.qualifyingDays28)
        : null,
    wordsIntroduced: input.wordsIntroduced,
    wordsRetained: input.wordsRetained,
    recallAccuracy:
      input.totalReviews > 0 ? round(input.correctReviews / input.totalReviews) : null,
    reviewDays28: input.reviewDays28,
    contextualUnderstanding:
      context.length > 0 ? round(context.reduce((a, b) => a + b, 0) / context.length) : null,
  };
}

/** Group user_vocab_records.learning_state into the 6 spec stages (:218-232). */
export function stageCounts(rows: { learning_state: string }[]): Record<string, number> {
  const counts: Record<string, number> = {
    unseen: 0,
    introduced: 0,
    learning: 0,
    developing: 0,
    established: 0,
    mastered: 0,
  };
  for (const row of rows) {
    if (row.learning_state in counts) counts[row.learning_state]! += 1;
  }
  return counts;
}
