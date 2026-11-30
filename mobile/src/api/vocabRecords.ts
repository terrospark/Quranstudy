import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS } from './queries';
import { createReviewRequestId } from './vocab';
import { writeOrQueue } from '../sync/queue';

// QHVLE Phase 2 — user vocabulary records, exercise events and verified lemma data.
// All parsers are tolerant: a missing or malformed field falls back to a safe default so
// a partially-synced server never crashes the app. Only the server computes stage rules
// (spec §14); the client just passes the learner's answers through.

export type LearningStage = 'unseen' | 'introduced' | 'learning' | 'developing' | 'established' | 'mastered';
export type ExerciseType =
  | 'arabic_to_meaning'
  | 'meaning_to_arabic'
  | 'listen_identify'
  | 'word_in_ayah'
  | 'fill_meaning'
  | 'root_identification';
export type ResponseRating = 'again' | 'hard' | 'good' | 'easy';
export type DimensionName = 'recognition' | 'meaning' | 'context' | 'retention';

export interface DimensionScores {
  recognition: number;
  meaning: number;
  context: number;
  retention: number;
}

export interface VocabRecord {
  lemma: string;
  learning_state: LearningStage;
  example: string | null;
  occurrences: number;
  surah_count: number;
  example_location: string | null;
  total_reviews?: number;
  correct_reviews?: number;
}

export interface VocabRecordsPage {
  records: VocabRecord[];
  frequency_source: 'derived_unverified';
  data_status: 'unverified';
}

export interface VocabRecordDetail extends VocabRecord {
  dimensions: DimensionScores;
  data_status: 'unverified';
}

/** Canonical data from the verified Quranic Arabic Corpus + QF glosses. */
export interface VerifiedLemma {
  arabic_text: string;
  normalized_text: string;
  root: string | null;
  primary_meaning: string | null;
  part_of_speech: string | null;
  occurrence_count: number;
  surah_count: number;
  frequency_rank: number | null;
  dataset_source: string;
  dataset_version: string;
  data_status: 'verified';
}

export interface ExerciseResult {
  lemma: string;
  learning_state: LearningStage;
  replayed: boolean;
  data_status: 'unverified';
}

export interface ExposureResult {
  lemma: string;
  context_understanding: 'unseen' | 'exposed' | 'recognised' | 'recalled';
  learning_state_unchanged: true;
  data_status: 'unverified';
}

export const VOCAB_RECORD_KEYS = {
  records: (learnerId: string | null) => ['vocab-records', learnerId] as const,
  record: (learnerId: string | null, lemma: string) => ['vocab-record', learnerId, lemma] as const,
  verified: (learnerId: string | null, lemma: string) => ['vocab-verified', learnerId, lemma] as const,
};

const STAGES: readonly LearningStage[] = ['unseen', 'introduced', 'learning', 'developing', 'established', 'mastered'];
const EXERCISES: readonly ExerciseType[] = [
  'arabic_to_meaning', 'meaning_to_arabic', 'listen_identify', 'word_in_ayah', 'fill_meaning', 'root_identification',
];
const RATINGS: readonly ResponseRating[] = ['again', 'hard', 'good', 'easy'];
const CONTEXTS: readonly ExposureResult['context_understanding'][] = ['unseen', 'exposed', 'recognised', 'recalled'];
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const nullableStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const stage = (v: unknown): LearningStage => STAGES.find((s) => s === v) ?? 'unseen';
const context = (v: unknown): ExposureResult['context_understanding'] => CONTEXTS.find((s) => s === v) ?? 'unseen';

function parseRecord(v: unknown): VocabRecord {
  const o = obj(v);
  return {
    lemma: str(o.lemma),
    learning_state: stage(o.learning_state),
    example: nullableStr(o.example),
    occurrences: num(o.occurrences),
    surah_count: num(o.surah_count),
    example_location: nullableStr(o.example_location),
    total_reviews: typeof o.total_reviews === 'number' ? o.total_reviews : undefined,
    correct_reviews: typeof o.correct_reviews === 'number' ? o.correct_reviews : undefined,
  };
}

export function parseVocabRecords(v: unknown): VocabRecordsPage {
  const o = obj(v);
  const rows = Array.isArray(o.records) ? o.records : [];
  return {
    records: rows.map(parseRecord),
    frequency_source: o.frequency_source === 'derived_unverified' ? 'derived_unverified' : 'derived_unverified',
    data_status: 'unverified',
  };
}

export function parseVocabRecordDetail(v: unknown): VocabRecordDetail {
  const o = obj(v);
  const d = obj(o.dimensions);
  return {
    ...parseRecord(v),
    dimensions: {
      recognition: num(d.recognition),
      meaning: num(d.meaning),
      context: num(d.context),
      retention: num(d.retention),
    },
    data_status: 'unverified',
  };
}

export function parseVerifiedLemma(v: unknown): VerifiedLemma {
  const o = obj(v);
  return {
    arabic_text: str(o.arabic_text),
    normalized_text: str(o.normalized_text),
    root: nullableStr(o.root),
    primary_meaning: nullableStr(o.primary_meaning),
    part_of_speech: nullableStr(o.part_of_speech),
    occurrence_count: num(o.occurrence_count),
    surah_count: num(o.surah_count),
    frequency_rank: typeof o.frequency_rank === 'number' ? o.frequency_rank : null,
    dataset_source: str(o.dataset_source),
    dataset_version: str(o.dataset_version),
    data_status: 'verified',
  };
}

export function parseExerciseResult(v: unknown): ExerciseResult {
  const o = obj(v);
  return {
    lemma: str(o.lemma),
    learning_state: stage(o.learning_state),
    replayed: o.replayed === true,
    data_status: 'unverified',
  };
}

export function parseExposureResult(v: unknown): ExposureResult {
  const o = obj(v);
  return {
    lemma: str(o.lemma),
    context_understanding: context(o.context_understanding),
    learning_state_unchanged: true,
    data_status: 'unverified',
  };
}

/** List the learner's vocabulary records, ordered by verified occurrence count. */
export function useVocabRecords(learnerId: string | null, state?: LearningStage) {
  return useQuery<VocabRecordsPage>({
    queryKey: [...VOCAB_RECORD_KEYS.records(learnerId), state ?? 'all'],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseVocabRecords(
        await api(
          `/v1/learners/${learnerId}/vocab/records${state ? `?state=${encodeURIComponent(state)}` : ''}`,
          { signal },
        ),
      ),
  });
}

/** One record with its four knowledge-dimension scores. */
export function useVocabRecord(learnerId: string | null, lemma: string | null) {
  return useQuery<VocabRecordDetail>({
    queryKey: VOCAB_RECORD_KEYS.record(learnerId, lemma ?? ''),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId && !!lemma,
    queryFn: async ({ signal }) =>
      parseVocabRecordDetail(
        await api(`/v1/learners/${learnerId}/vocab/records/${encodeURIComponent(lemma!)}`, { signal }),
      ),
  });
}

/** Canonical lemma data from the verified corpus; 503 if the lemma is not in the dataset. */
export function useVerifiedLemma(learnerId: string | null, lemma: string | null) {
  return useQuery<VerifiedLemma>({
    queryKey: VOCAB_RECORD_KEYS.verified(learnerId, lemma ?? ''),
    staleTime: Infinity,
    enabled: !!learnerId && !!lemma,
    retry: false,
    queryFn: async ({ signal }) =>
      parseVerifiedLemma(
        await api(`/v1/learners/${learnerId}/vocab/records/${encodeURIComponent(lemma!)}/verified`, { signal }),
      ),
  });
}

/** Introduce a lemma (unseen → introduced). Never resets an existing record. */
export function useIntroduceVocab(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { lemma: string; example?: string }) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      return parseExerciseResult(
        await api(`/v1/learners/${learnerId}/vocab/records`, {
          method: 'POST',
          body: { lemma: input.lemma, ...(input.example ? { example: input.example } : {}) },
        }),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: VOCAB_RECORD_KEYS.records(learnerId) });
    },
  });
}

/** Record one of the six exercise answers; stage transition is computed server-side. */
export function useVocabExercise(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      lemma: string;
      exerciseType: ExerciseType;
      correct: boolean;
      rating?: ResponseRating;
      responseTimeMs?: number;
      requestId?: string;
    }) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      if (!EXERCISES.includes(input.exerciseType)) throw new ApiError(0, 'invalid_exercise', 'Unknown exercise type.');
      if (input.rating && !RATINGS.includes(input.rating)) throw new ApiError(0, 'invalid_rating', 'Unknown rating.');
      const requestId = input.requestId ?? createReviewRequestId();
      const path = `/v1/learners/${learnerId}/vocab/records/${encodeURIComponent(input.lemma)}/exercise`;
      const body = {
        request_id: requestId,
        exercise_type: input.exerciseType,
        correct: input.correct,
        ...(input.rating ? { rating: input.rating } : {}),
        ...(input.responseTimeMs != null ? { response_time_ms: input.responseTimeMs } : {}),
      };
      const { result: j } = await writeOrQueue<Record<string, unknown>>(
        { type: 'vocab_exercise', path, method: 'POST', body, learnerId, requestId },
        () => api(path, { method: 'POST', body }),
        { lemma: input.lemma },
      );
      return parseExerciseResult(j);
    },
    onSuccess: (_result, input) => {
      void qc.invalidateQueries({ queryKey: VOCAB_RECORD_KEYS.records(learnerId) });
      void qc.invalidateQueries({ queryKey: VOCAB_RECORD_KEYS.record(learnerId, input.lemma) });
    },
  });
}

/** Record a contextual encounter in an ayah. Exposure never marks recall or mastery. */
export function useVocabExposure(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { lemma: string; location?: string; revealed?: boolean; independentlyRecalled?: boolean }) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const requestId = createReviewRequestId();
      const path = `/v1/learners/${learnerId}/vocab/records/${encodeURIComponent(input.lemma)}/exposure`;
      const body = {
        ...(input.location ? { location: input.location } : {}),
        revealed: input.revealed ?? false,
        independently_recalled: input.independentlyRecalled ?? false,
        request_id: requestId,
      };
      const { result } = await writeOrQueue(
        { type: 'vocab_exposure', path, method: 'POST', body, learnerId, requestId },
        async () => parseExposureResult(await api(path, { method: 'POST', body })),
        // Offline fallback: exposure is a background observation; the record will refresh on reconnect.
        { lemma: input.lemma, context_understanding: 'exposed' as const, learning_state_unchanged: true, data_status: 'unverified' as const },
      );
      return result;
    },
    onSuccess: (_result, input) => {
      void qc.invalidateQueries({ queryKey: VOCAB_RECORD_KEYS.record(learnerId, input.lemma) });
    },
  });
}
