// QHVLE Phase 3: unified due queue + workload settings (thin client, no algorithm here).
// The server is the authority on due dates and new-word allowances (algo.txt :904-905).
import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { localDate, LIVE_STALE_MS } from './queries';
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const int = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback);

export interface DueReview {
  source: 'word' | 'vocab_record';
  lemma: string;
  dueOn: string;
  learningState?: string;
  nextIntervals?: Record<'again' | 'hard' | 'good' | 'easy', string>;
}

export interface WorkloadSettings {
  newWordsPerDay: number;
  maxVocabularyReviews: number;
  maxNewWords: number;
  minNewWords: number;
}

export function parseDueQueue(json: unknown): DueReview[] {
  const rows = Array.isArray(json) ? json : obj(json).due;
  if (!Array.isArray(rows)) return [];
  return rows.filter(isObj).map((r) => ({
    // The route labels each row `item_type`; `source` is the pre-Phase-3 name.
    source: (r.item_type ?? r.source) === 'vocab_record' ? 'vocab_record' : 'word',
    lemma: String(r.lemma ?? ''),
    dueOn: String(r.due_on ?? r.dueOn ?? ''),
    learningState: typeof r.learning_state === 'string' ? r.learning_state : undefined,
    nextIntervals:
      isObj(r.next_intervals) || isObj(r.nextIntervals)
        ? {
            again: String(obj(r.next_intervals ?? r.nextIntervals).again ?? ''),
            hard: String(obj(r.next_intervals ?? r.nextIntervals).hard ?? ''),
            good: String(obj(r.next_intervals ?? r.nextIntervals).good ?? ''),
            easy: String(obj(r.next_intervals ?? r.nextIntervals).easy ?? ''),
          }
        : undefined,
  }));
}

export function parseWorkloadSettings(json: unknown): WorkloadSettings {
  const s = obj(obj(json).settings);
  return {
    newWordsPerDay: Math.min(50, Math.max(0, int(s.new_words_per_day, 10))),
    maxVocabularyReviews: Math.min(200, Math.max(0, int(s.max_vocab_reviews, 30))),
    maxNewWords: Math.min(50, Math.max(0, int(s.max_new_words, 10))),
    minNewWords: Math.min(50, Math.max(0, int(s.min_new_words, 0))),
  };
}

export function useDueReviews(learnerId: string | null, date?: string, limit = 50) {
  const day = date ?? localDate();
  return useQuery<DueReview[]>({
    queryKey: ['reviews-due', learnerId, day, limit],
    enabled: !!learnerId,
    staleTime: LIVE_STALE_MS,
    queryFn: async ({ signal }) =>
      parseDueQueue(
        await api(
          `/v1/learners/${learnerId}/reviews/due?${new URLSearchParams({ date: day, limit: String(limit) })}`,
          { signal },
        ),
      ),
  });
}

export function useWorkloadSettings(learnerId: string | null) {
  return useQuery<WorkloadSettings>({
    queryKey: ['workload-settings', learnerId],
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseWorkloadSettings(await api(`/v1/learners/${learnerId}/settings`, { signal })),
  });
}

export interface AlgorithmVersion {
  version: string;
  habit: { evaluationWindowDays: number; goalAdjustmentDays: number; maximumIncreasePercent: number };
  vocabulary: { selectionStrategy: string; defaultNewWords: number; maximumNewWords: number; maximumReviews: number };
  retention: { scheduler: string; schedulerVersion: string };
}

/** The active algorithm config version (spec §22); read-only, stable so cached. */
export function parseAlgorithmVersion(json: unknown): AlgorithmVersion | null {
  const c = obj(obj(json).config);
  const version = typeof c.algorithm_version === 'string' ? c.algorithm_version : null;
  if (!version) return null;
  const habit = obj(c.habit);
  const vocab = obj(c.vocabulary);
  const retention = obj(c.retention);
  return {
    version,
    habit: {
      evaluationWindowDays: int(habit.evaluation_window_days, 28),
      goalAdjustmentDays: int(habit.goal_adjustment_days, 7),
      maximumIncreasePercent: int(habit.maximum_increase_percent, 10),
    },
    vocabulary: {
      selectionStrategy: String(vocab.selection_strategy ?? 'frequency_first'),
      defaultNewWords: int(vocab.default_new_words, 5),
      maximumNewWords: int(vocab.maximum_new_words, 10),
      maximumReviews: int(vocab.maximum_reviews, 30),
    },
    retention: {
      scheduler: String(retention.scheduler ?? 'FSRS'),
      schedulerVersion: String(retention.scheduler_version ?? ''),
    },
  };
}

export function useAlgorithmVersion() {
  return useQuery<AlgorithmVersion | null>({
    queryKey: ['algorithm-version'],
    staleTime: Infinity,
    queryFn: async ({ signal }) => parseAlgorithmVersion(await api('/v1/algorithm-version', { signal })),
  });
}
