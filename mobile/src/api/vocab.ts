import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS, localDate } from './queries';

// Vocabulary practice (spec §6.5, §8). Parsers never throw: a missing field falls back to a default.

export type WordState = 'new' | 'learning' | 'mastered';
export type QuizMode = 'meaning' | 'word' | 'audio' | 'review';

export interface VocabSummary {
  mastered: number;
  learning: number;
  remaining: number;
  total: number;
  /** Words whose next ask is today or earlier. */
  due: number;
  /** Fraction of all Qur'an word occurrences whose lemmas are in each learned state. */
  coverage: { mastered: number; learning: number };
}

export interface QuizQuestion {
  lemma: string;
  /** One place the word appears: audio and "see in context". */
  location: string;
  pos: string;
  gloss: string;
  /** What is shown: the Arabic lemma, or the gloss in `word` mode. */
  prompt: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  state: WordState;
}

export interface VocabWord {
  lemma: string;
  gloss: string;
  pos: string;
  state: WordState;
  streak: number;
  dueOn: string | null;
  example: string;
  /** Number of matching Qur'an word occurrences. */
  occurrences: number;
}

export interface WordsPage {
  words: VocabWord[];
  next: string | null;
  total: number;
  /** Fraction of all Qur'an words represented by the first 100 filtered lemmas by frequency. */
  topShare: number;
}

export interface QuizParams {
  mode: QuizMode;
  count: number;
  chapter?: number;
  from?: number;
  to?: number;
}

export interface WordsFilter {
  state: 'all' | WordState;
  q?: string;
  chapter?: number;
  pos?: 'all' | 'N' | 'V' | 'ADJ' | 'PN';
  sort?: 'frequency' | 'alpha';
}

export const VOCAB_KEYS = { summary: 'vocab-summary', quiz: 'vocab-quiz', words: 'vocab-words' } as const;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Json => (isObj(v) ? v : {});
const int = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback);
const fraction = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const STATES: readonly WordState[] = ['new', 'learning', 'mastered'];
const state = (v: unknown): WordState => STATES.find((s) => s === v) ?? 'new';

export function parseVocabSummary(json: unknown): VocabSummary {
  const j = obj(json);
  const coverage = obj(j.coverage);
  return {
    mastered: int(j.mastered),
    learning: int(j.learning),
    remaining: int(j.remaining),
    total: int(j.total),
    due: int(j.due),
    coverage: { mastered: fraction(coverage.mastered), learning: fraction(coverage.learning) },
  };
}

/** Questions with a prompt, four options and an answer inside them; anything else is dropped. */
export function parseQuiz(json: unknown): QuizQuestion[] {
  const list = obj(json).questions;
  if (!Array.isArray(list)) return [];
  const out: QuizQuestion[] = [];
  for (const raw of list) {
    const j = obj(raw);
    const options = Array.isArray(j.options) ? j.options.map(String) : [];
    const answer = int(j.answer, -1);
    if (!str(j.lemma) || !str(j.prompt) || options.length < 2 || answer < 0 || answer >= options.length) continue;
    out.push({
      lemma: str(j.lemma),
      location: str(j.location),
      pos: str(j.pos),
      gloss: str(j.gloss),
      prompt: str(j.prompt),
      options,
      answer,
      state: state(j.state),
    });
  }
  return out;
}

export function parseWords(json: unknown): WordsPage {
  const j = obj(json);
  const words = Array.isArray(j.words) ? j.words.map(obj) : [];
  return {
    words: words.map((w) => ({
      lemma: str(w.lemma),
      gloss: str(w.gloss),
      pos: str(w.pos),
      state: state(w.state),
      streak: int(w.streak),
      dueOn: typeof w.due_on === 'string' ? w.due_on : null,
      example: str(w.example),
      occurrences: int(w.occurrences),
    })),
    next: typeof j.next === 'string' ? j.next : null,
    total: int(j.total),
    topShare: fraction(j.topShare),
  };
}

/** "4.74%": how much of the vocabulary is mastered, two decimals. */
export function coveragePercent(s: VocabSummary): string {
  const pct = s.total > 0 ? (s.mastered / s.total) * 100 : 0;
  return `${pct.toFixed(2)}%`;
}

const qs = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');

export const useVocabSummary = (learnerId: string | null) =>
  useQuery<VocabSummary>({
    queryKey: [VOCAB_KEYS.summary, learnerId],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) => parseVocabSummary(await api(`/v1/learners/${learnerId}/vocab/summary`, { signal })),
  });

/** One quiz per session: fetched when the screen opens and never served from cache. */
export const useQuizQuestions = (learnerId: string | null, params: QuizParams, enabled = true) =>
  useQuery<QuizQuestion[]>({
    queryKey: [VOCAB_KEYS.quiz, learnerId, params],
    staleTime: 0,
    gcTime: 0,
    enabled: !!learnerId && enabled,
    queryFn: async ({ signal }) =>
      parseQuiz(
        await api(
          `/v1/learners/${learnerId}/vocab/quiz?${qs({ mode: params.mode, count: params.count, chapter: params.chapter, from: params.from, to: params.to })}`,
          { signal },
        ),
      ),
  });

export interface AnswerResult {
  lemma: string;
  state: WordState;
  streak: number;
  dueOn: string | null;
}

export function useAnswerWord(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { lemma: string; correct: boolean }): Promise<AnswerResult> => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const j = obj(
        await api(`/v1/learners/${learnerId}/vocab/answer`, { method: 'POST', body: { ...input, date: localDate() } }),
      );
      return { lemma: str(j.lemma), state: state(j.state), streak: int(j.streak), dueOn: typeof j.due_on === 'string' ? j.due_on : null };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.summary, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.words, learnerId] });
    },
  });
}

export const useVocabWords = (learnerId: string | null, filter: WordsFilter) =>
  useInfiniteQuery<WordsPage, Error, { pages: WordsPage[]; pageParams: unknown[] }, unknown[], string | null>({
    queryKey: [VOCAB_KEYS.words, learnerId, filter],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    initialPageParam: null,
    getNextPageParam: (last) => last.next,
    queryFn: async ({ pageParam, signal }) =>
      parseWords(
        await api(
          `/v1/learners/${learnerId}/vocab/words?${qs({ state: filter.state, q: filter.q, pos: filter.pos, sort: filter.sort, chapter: filter.chapter, cursor: pageParam ?? undefined })}`,
          { signal },
        ),
      ),
  });
