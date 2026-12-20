/**
 * QHVLE Phase 4 — daily plan coordinator (spec algo.txt:369-449).
 *
 * Pure logic: no DB, clock, network or Quranic text. The route layer gathers the eight
 * input families (:373-392) and passes them in; this module runs steps 1-8 (:393-447),
 * applies the workload constraints (:448-449), enforces the plan priority order (:450-468)
 * and gates behaviour on the versioned personalisation flags (:1230-1234).
 *
 * Every number here is derived from the learner's real state or from documented policy
 * constants for time estimates. No sample/hardcoded result is ever inserted (:1424).
 */
import {
  calculateHabitMetrics,
  adaptReadingGoal,
  type HabitDay,
  type HabitMetrics,
  type HabitRules,
} from './habit.js';
import { calculateNewWordLimit, dueQueueCap, type WorkloadConfig } from './workload.js';
import { selectNextWords, type WordCandidate } from './learningStages.js';
import type { ContextualPractice } from './contextualAyahs.js';

/** Documented time policy (minutes) — estimates only, never Quranic data. */
export const TIME_POLICY = {
  minutesPerAyahRead: 1,
  minutesPerPageRead: 2,
  minutesPerReadingMinute: 1,
  minutesPerReview: 0.5,
  minutesPerNewWord: 1,
  minutesPerContextAyah: 1.5,
} as const;

export type PlanActivityType =
  'reading' | 'vocabulary_review' | 'new_vocabulary' | 'context_practice';

export interface PlanActivityDraft {
  type: PlanActivityType;
  referenceId: string | null;
  order: number;
}

export interface PersonalisationFlags {
  contextual_reinforcement: boolean;
  adaptive_reading_goals: boolean;
  backlog_management: boolean;
}

export interface DailyPlanInput {
  /** Learner's resolved LOCAL date (YYYY-MM-DD). */
  date: string;
  algorithmVersion: string;
  flags: PersonalisationFlags;
  /** Habit engine inputs: reading behaviour and the current canonical goal. */
  habitDays: readonly HabitDay[];
  habitRules: HabitRules;
  goal: {
    unit: 'ayahs' | 'pages' | 'minutes' | 'juz';
    amount: number;
    fixedGoal: boolean;
    maxDailyTarget: number | null;
  };
  /** Whole local days since meaningful reading, from the all-time last activity. */
  inactivityDays: number | null;
  /** Due vocabulary (both stores already unioned) and the review backlog. */
  dueReviews: number;
  /** Learner's preferred new words/day; workload rules give the hard caps. */
  preferredNewWords: number;
  workload: WorkloadConfig;
  /** Verified frequency-ranked candidates (no text, no invented frequencies). */
  newCandidates: readonly WordCandidate[];
  /** Pre-ranked contextual ayahs (verse keys only), already gated by the caller's flag. */
  contextualAyahs: readonly ContextualPractice[];
  /** Learner's stated study-time preference; used only to trim optional activities. */
  availableStudyMinutes?: number | null;
  /** Learning level (§8.1) — early readers get a gentler, achievable reading target. */
  learningLevel?: string | null;
}

export interface DailyPlan {
  date: string;
  algorithmVersion: string;
  readingGoal: {
    unit: 'ayahs' | 'pages' | 'minutes' | 'juz';
    target: number;
    adjusted: boolean;
    reason: string | null;
  };
  vocabularyReviews: number;
  newVocabulary: string[];
  contextualPractice: ContextualPractice[];
  habitMetrics: HabitMetrics;
  estimatedDurationMinutes: number;
  activities: PlanActivityDraft[];
}

const ceil = (n: number): number => Math.max(0, Math.ceil(n));

function readingMinutes(unit: DailyPlanInput['goal']['unit'], target: number): number {
  switch (unit) {
    case 'minutes':
      return target * TIME_POLICY.minutesPerReadingMinute;
    case 'pages':
      return target * TIME_POLICY.minutesPerPageRead;
    case 'ayahs':
      return target * TIME_POLICY.minutesPerAyahRead;
    case 'juz':
      // A juz is about twenty mushaf pages.
      return target * 20 * TIME_POLICY.minutesPerPageRead;
  }
}

function estimateDuration(input: {
  goal: DailyPlanInput['goal'];
  readingTarget: number;
  reviews: number;
  newWords: number;
  context: number;
}): number {
  return ceil(
    readingMinutes(input.goal.unit, input.readingTarget) +
      input.reviews * TIME_POLICY.minutesPerReview +
      input.newWords * TIME_POLICY.minutesPerNewWord +
      input.context * TIME_POLICY.minutesPerContextAyah,
  );
}

/**
 * Run the coordinating algorithm. The order of construction is the plan priority order:
 * reading → due reviews → new vocabulary → contextual practice (:455-466). Reading is
 * always emitted and is never made dependent on vocabulary work (:467-468).
 */
export function generateDailyPlan(input: DailyPlanInput): DailyPlan {
  const { flags, goal, workload } = input;

  // Step 2 — rolling 28-day reading behaviour.
  const habitMetrics = calculateHabitMetrics(
    input.habitDays,
    input.date,
    input.habitRules.evaluationWindowDays,
    input.habitRules,
  );

  // Steps 3 — adapt the reading goal (proposal only), unless the flag turns adaptation off.
  const from = new Date(`${input.date}T00:00:00Z`);
  const adjustmentDays = input.habitRules.goalAdjustmentDays;
  const start = new Date(from.getTime() - (adjustmentDays - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const last7 = input.habitDays.filter((d) => d.date >= start && d.date <= input.date);
  const achievementsLast7 = last7.filter((d) => d.ayahsRead > 0 && d.targetMet).length;
  const restDaysLast7 = last7.filter((d) => d.restDay).length;
  const adjustment = flags.adaptive_reading_goals
    ? adaptReadingGoal(
        {
          achievementsLast7,
          currentAmount: goal.amount,
          fixedGoal: goal.fixedGoal,
          maxDailyTarget: goal.maxDailyTarget,
          unit: goal.unit,
          inactivityDays: input.inactivityDays,
          restDaysLast7,
        },
        input.habitRules,
      )
    : null;
  let readingTarget = adjustment?.recommendedAmount ?? Math.max(1, Math.floor(goal.amount));
  // §8.1 "learning level": never overwhelm a reader who is still learning letters. This is
  // a documented safety cap, not a Quranic fact; adaptive goals and fixed goals still win.
  if (
    !goal.fixedGoal &&
    (input.learningLevel === 'cannot_read' || input.learningLevel === 'learning_letters')
  ) {
    readingTarget = Math.min(readingTarget, 1);
  }
  const readingGoal: DailyPlan['readingGoal'] = {
    unit: goal.unit,
    target: readingTarget,
    adjusted: adjustment?.adjustment !== 'none' && adjustment?.adjustment !== undefined,
    reason: adjustment?.reason ?? 'adaptive_reading_goals_disabled',
  };

  // Step 4 — due reviews, capped by the configured sitting size (:317, :448).
  const vocabularyReviews = dueQueueCap(input.dueReviews, workload);

  // Step 5 — backlog-aware new-word allowance (:331-343), gated by the flag.
  // When backlog management is off we still clamp to the configured hard maximum.
  const newWordLimit = flags.backlog_management
    ? calculateNewWordLimit(input.dueReviews, input.preferredNewWords, workload)
    : Math.max(0, Math.min(workload.maxNewWords, Math.floor(input.preferredNewWords)));

  // Step 6 — frequency-first selection from VERIFIED candidates only (:427-431).
  const newVocabulary = selectNextWords([...input.newCandidates], {
    dailyNewWordLimit: newWordLimit,
    today: input.date,
  }).map((c) => c.lemma);

  // Step 7 — contextual ayahs already ranked by the pure selector (:433-438).
  let contextualPractice = flags.contextual_reinforcement ? [...input.contextualAyahs] : [];

  // "Available study time" (:391) trims OPTIONAL work only; reading and due reviews are
  // protected (:455-460). New words are next (:462-463), context practice last (:464-466).
  if (input.availableStudyMinutes != null && input.availableStudyMinutes >= 0) {
    const protectedMinutes =
      readingMinutes(goal.unit, readingTarget) + vocabularyReviews * TIME_POLICY.minutesPerReview;
    let budget = Math.max(0, input.availableStudyMinutes - protectedMinutes);
    const take = (minutesEach: number, available: number): number => {
      const n = Math.min(available, Math.floor(budget / minutesEach));
      budget -= n * minutesEach;
      return n;
    };
    newVocabulary.splice(take(TIME_POLICY.minutesPerNewWord, newVocabulary.length));
    contextualPractice = contextualPractice.slice(
      0,
      take(TIME_POLICY.minutesPerContextAyah, contextualPractice.length),
    );
  }

  // Step 8 — construct the plan (:440-447). Emit only activities that carry real work
  // so a plan never shows a phantom vocabulary/context task (cross-check P3). Reading is
  // always present and never depends on vocabulary (:467-468).
  const activities: PlanActivityDraft[] = [];
  let order = 0;
  activities.push({ type: 'reading', referenceId: null, order: order++ });
  if (vocabularyReviews > 0) {
    activities.push({ type: 'vocabulary_review', referenceId: null, order: order++ });
  }
  if (newVocabulary.length > 0) {
    activities.push({
      type: 'new_vocabulary',
      referenceId: newVocabulary.join(','),
      order: order++,
    });
  }
  // One context activity per selected ayah, each carrying its real verse key (:804-805).
  for (const ayah of contextualPractice) {
    activities.push({ type: 'context_practice', referenceId: ayah.verseKey, order: order++ });
  }
  const durationInput = {
    goal,
    readingTarget,
    reviews: vocabularyReviews,
    newWords: newVocabulary.length,
    context: contextualPractice.length,
  };

  return {
    date: input.date,
    algorithmVersion: input.algorithmVersion,
    readingGoal,
    vocabularyReviews,
    newVocabulary,
    contextualPractice,
    habitMetrics,
    estimatedDurationMinutes: estimateDuration(durationInput),
    activities,
  };
}
