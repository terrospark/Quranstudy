/**
 * Versioned algorithm configuration (spec algo.txt:1208-1240, execution rule :1393).
 *
 * Every learning rule that the spec says must be configurable lives in ONE versioned
 * document instead of being scattered as magic numbers through the modules. The document
 * is stored in `algorithm_versions` (one active row) and every algorithm module receives
 * the values explicitly. This module is pure: no DB handle, no clock, no Quranic data.
 */
import { z } from 'zod';

export const algorithmConfigSchema = z.object({
  algorithm_version: z.string().min(1).max(30),
  habit: z.object({
    evaluation_window_days: z.number().int().min(1).max(365),
    goal_adjustment_days: z.number().int().min(1).max(30),
    maximum_increase_percent: z.number().int().min(1).max(100),
  }),
  vocabulary: z.object({
    selection_strategy: z.enum(['frequency_first']),
    default_new_words: z.number().int().min(0).max(50),
    maximum_new_words: z.number().int().min(0).max(50),
    maximum_reviews: z.number().int().min(0).max(200),
  }),
  retention: z.object({
    scheduler: z.enum(['FSRS']),
    /** Human-readable, pinned library version (:1228). */
    scheduler_version: z.string().min(1).max(60),
    /** Small integer schema number stored on each card; bump when invalidation is needed. */
    scheduler_schema_version: z.number().int().min(1).max(32_767),
  }),
  personalisation: z.object({
    contextual_reinforcement: z.boolean(),
    adaptive_reading_goals: z.boolean(),
    backlog_management: z.boolean(),
  }),
});

export type AlgorithmConfig = z.infer<typeof algorithmConfigSchema>;

/** The shipped v1 defaults, matching the spec's example (algo.txt:1214-1227). */
export const DEFAULT_ALGORITHM_CONFIG: AlgorithmConfig = Object.freeze({
  algorithm_version: '1.0.0',
  habit: {
    evaluation_window_days: 28,
    goal_adjustment_days: 7,
    maximum_increase_percent: 10,
  },
  vocabulary: {
    selection_strategy: 'frequency_first' as const,
    default_new_words: 5,
    maximum_new_words: 10,
    maximum_reviews: 30,
  },
  retention: {
    scheduler: 'FSRS' as const,
    scheduler_version: 'ts-fsrs-5.2.3',
    scheduler_schema_version: 1,
  },
  personalisation: {
    contextual_reinforcement: true,
    adaptive_reading_goals: true,
    backlog_management: true,
  },
});

/**
 * Validate a DB-loaded (or injected) config. Malformed values never reach an algorithm:
 * the caller receives the shipped default instead of a half-applied configuration.
 */
export function parseAlgorithmConfig(json: unknown): AlgorithmConfig {
  const parsed = algorithmConfigSchema.safeParse(json);
  return parsed.success ? parsed.data : DEFAULT_ALGORITHM_CONFIG;
}

/** Habit-rule subset consumed by the pure habit module. */
export function habitRules(config: AlgorithmConfig = DEFAULT_ALGORITHM_CONFIG) {
  return {
    evaluationWindowDays: config.habit.evaluation_window_days,
    goalAdjustmentDays: config.habit.goal_adjustment_days,
    maximumIncreasePercent: config.habit.maximum_increase_percent,
  };
}

/** Workload subset consumed by the pure workload module. */
export function workloadRules(config: AlgorithmConfig = DEFAULT_ALGORITHM_CONFIG) {
  return {
    newWordsPerDay: config.vocabulary.default_new_words,
    maxNewWords: config.vocabulary.maximum_new_words,
    maxVocabularyReviews: config.vocabulary.maximum_reviews,
    minNewWords: 0,
  };
}

/**
 * The integer stored with each FSRS snapshot (:1228). Comes from the explicit,
 * validated `scheduler_schema_version` — bump it in a new config version whenever a
 * change must invalidate old cards; the pinned library string stays human-readable.
 */
export function schedulerVersionNumber(config: AlgorithmConfig = DEFAULT_ALGORITHM_CONFIG): number {
  return config.retention.scheduler_schema_version;
}
