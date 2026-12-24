import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS, localDate } from './queries';
import { writeOrQueue } from '../sync/queue';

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

export const VOCAB_KEYS = {
  summary: 'vocab-summary',
  quiz: 'vocab-quiz',
  words: 'vocab-words',
  word: 'vocab-word',
  path: 'word-path',
  due: 'vocab-due',
  known: 'vocab-known',
} as const;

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

/** One word's saved state; a word never practised reads as 'new'. */
export interface VocabWordState {
  lemma: string;
  state: WordState;
  streak: number;
  dueOn: string | null;
  example: string | null;
}

export interface WordPathStage {
  count: number;
  coverage: number;
  unlocked: boolean;
  completed: boolean;
}

export interface WordPathItem {
  lemma: string;
  root: string | null;
  pos: string;
  gloss: string;
  occurrences: number;
  surahSpread: number;
  example: string;
  verseKey: string;
  state: WordState;
  dueOn: string | null;
  groupKey: string;
}

export interface WordPathPage {
  stage: number;
  newWordsPerDay: number;
  remainingToday: number;
  stages: WordPathStage[];
  total: number;
  stageTotal: number;
  next: number | null;
  items: WordPathItem[];
}

export type WordRating = 'again' | 'hard' | 'good' | 'easy';

export interface VocabDueItem {
  itemType: 'word';
  key: string;
  lemma: string;
  gloss: string;
  example: string;
  dueOn: string;
  stability: number | null;
  difficulty: number | null;
  nextIntervals: Record<WordRating, string>;
}

export interface VocabDuePage {
  date: string;
  due: VocabDueItem[];
}

export interface WordReviewResult {
  itemType: 'word';
  key: string;
  rating: WordRating;
  state: Exclude<WordState, 'new'>;
  stability: number;
  difficulty: number;
  dueOn: string;
  lastReviewedAt: string;
  scheduledDays: number;
  reps: number;
  lapses: number;
}

export interface KnownWords {
  chapter: number | null;
  lemmas: string[];
}

const RATINGS: readonly WordRating[] = ['again', 'hard', 'good', 'easy'];

export function parseWordPath(json: unknown): WordPathPage {
  const j = obj(json);
  return {
    stage: int(j.stage),
    newWordsPerDay: Math.min(50, Math.max(0, int(j.new_words_per_day, 10))),
    remainingToday: Math.min(50, Math.max(0, int(j.remaining_today, 10))),
    stages: (Array.isArray(j.stages) ? j.stages : []).filter(isObj).map((s) => ({
      count: int(s.count),
      coverage: fraction(s.coverage),
      unlocked: s.unlocked === true,
      completed: s.completed === true,
    })),
    total: int(j.total),
    stageTotal: int(j.stage_total),
    next: typeof j.next === 'number' && Number.isFinite(j.next) ? Math.max(0, Math.trunc(j.next)) : null,
    items: (Array.isArray(j.items) ? j.items : [])
      .filter(isObj)
      .filter((item) => str(item.lemma) !== '')
      .map((item) => ({
        lemma: str(item.lemma),
        root: typeof item.root === 'string' ? item.root : null,
        pos: str(item.pos),
        gloss: str(item.gloss),
        occurrences: int(item.occurrences),
        surahSpread: int(item.surah_spread),
        example: str(item.example),
        verseKey: str(item.verse_key),
        state: state(item.state),
        dueOn: typeof item.due_on === 'string' ? item.due_on : null,
        groupKey: str(item.group_key),
      })),
  };
}

export function parseVocabDue(json: unknown): VocabDuePage {
  const j = obj(json);
  return {
    date: str(j.date),
    due: (Array.isArray(j.due) ? j.due : [])
      .filter(isObj)
      .filter((item) => item.item_type === undefined || item.item_type === 'word')
      .filter((item) => str(item.lemma) !== '')
      .map((item) => ({
        itemType: 'word',
        key: str(item.key) || str(item.lemma),
        lemma: str(item.lemma),
        gloss: str(item.gloss),
        example: str(item.example),
        dueOn: str(item.due_on),
        stability: typeof item.stability === 'number' && Number.isFinite(item.stability) ? item.stability : null,
        difficulty: typeof item.difficulty === 'number' && Number.isFinite(item.difficulty) ? item.difficulty : null,
        nextIntervals: {
          again: str(isObj(item.nextIntervals) ? item.nextIntervals.again : undefined),
          hard: str(isObj(item.nextIntervals) ? item.nextIntervals.hard : undefined),
          good: str(isObj(item.nextIntervals) ? item.nextIntervals.good : undefined),
          easy: str(isObj(item.nextIntervals) ? item.nextIntervals.easy : undefined),
        },
      })),
  };
}

export function parseWordReview(json: unknown): WordReviewResult {
  const j = obj(json);
  return {
    itemType: 'word',
    key: str(j.key) || str(j.lemma),
    rating: RATINGS.find((value) => value === j.rating) ?? 'good',
    state: j.state === 'mastered' ? 'mastered' : 'learning',
    stability: typeof j.stability === 'number' && Number.isFinite(j.stability) ? j.stability : 0,
    difficulty: typeof j.difficulty === 'number' && Number.isFinite(j.difficulty) ? j.difficulty : 0,
    dueOn: str(j.due_on),
    lastReviewedAt: str(j.last_reviewed_at),
    scheduledDays: int(j.scheduled_days),
    reps: int(j.reps),
    lapses: int(j.lapses),
  };
}

export function parseKnownWords(json: unknown): KnownWords {
  const j = obj(json);
  return {
    chapter: typeof j.chapter === 'number' && Number.isFinite(j.chapter) ? int(j.chapter) : null,
    lemmas: Array.isArray(j.lemmas) ? j.lemmas.filter((lemma): lemma is string => typeof lemma === 'string') : [],
  };
}

export function parseVocabWord(json: unknown): VocabWordState {
  const j = obj(json);
  return {
    lemma: str(j.lemma),
    state: state(j.state),
    streak: int(j.streak),
    dueOn: typeof j.due_on === 'string' ? j.due_on : null,
    example: typeof j.example === 'string' ? j.example : null,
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
    /**
     * `requestId`: one made and saved before sending, so sending the same answer again counts once.
     * `queue: false`: the caller keeps the answer itself, so being offline is an error, not a second saved copy.
     */
    mutationFn: async ({ requestId = createReviewRequestId(), queue = true, ...input }: { lemma: string; correct: boolean; requestId?: string; queue?: boolean }): Promise<AnswerResult> => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const date = localDate();
      const path = `/v1/learners/${learnerId}/vocab/answer`;
      const body = { ...input, date, request_id: requestId };
      const send = () => api<Record<string, unknown>>(path, { method: 'POST', body });
      const { result: j, queued } = queue
        ? await writeOrQueue<Record<string, unknown>>({ type: 'vocab_answer', path, method: 'POST', body, learnerId, requestId }, send, { lemma: input.lemma })
        : { result: await send(), queued: false };
      // A queued answer is treated as correct-for-now locally; the server corrects
      // the real schedule when it replays with the same request_id.
      if (queued) {
        return { lemma: input.lemma, state: input.correct ? 'mastered' : 'learning', streak: input.correct ? 1 : 0, dueOn: date };
      }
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

/** The learner's saved state for one word (new when never practised). */
export const useVocabWord = (learnerId: string | null, lemma: string) =>
  useQuery<VocabWordState>({
    queryKey: [VOCAB_KEYS.word, learnerId, lemma],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId && lemma !== '',
    queryFn: async ({ signal }) =>
      parseVocabWord(await api(`/v1/learners/${learnerId}/vocab/words/${encodeURIComponent(lemma)}`, { signal })),
  });

/** A ranked, server-ordered stage; cursor is the next numeric offset from the response. */
export const useWordPath = (learnerId: string | null, stage: number, limit = 50) =>
  useInfiniteQuery<
    WordPathPage,
    Error,
    { pages: WordPathPage[]; pageParams: unknown[] },
    unknown[],
    number
  >({
    queryKey: [VOCAB_KEYS.path, learnerId, stage, limit, localDate()],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    initialPageParam: 0,
    getNextPageParam: (last) => last.next ?? undefined,
    queryFn: async ({ pageParam, signal }) =>
      parseWordPath(
        await api(
          `/v1/learners/${learnerId}/word-path?${qs({ stage, cursor: pageParam, limit, date: localDate() })}`,
          { signal },
        ),
      ),
  });

export function useSetNewWordsPerDay(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (newWordsPerDay: number) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const j = obj(
        await api(`/v1/learners/${learnerId}/settings`, {
          method: 'PUT',
          body: { new_words_per_day: newWordsPerDay },
        }),
      );
      return Math.min(50, Math.max(0, int(obj(j.settings).new_words_per_day, newWordsPerDay)));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.path, learnerId] });
    },
  });
}

export const useVocabDue = (learnerId: string | null, date?: string, limit = 50) => {
  const requestedDate = date ?? localDate();
  return useQuery<VocabDuePage>({
    queryKey: [VOCAB_KEYS.due, learnerId, requestedDate, limit],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseVocabDue(
        await api(`/v1/learners/${learnerId}/vocab/due?${qs({ date: requestedDate, limit })}`, { signal }),
      ),
  });
};

/** Mastered lemmas that actually occur in one Reader chapter. */
export const useKnownWords = (learnerId: string | null, chapter: number) =>
  useQuery<KnownWords>({
    queryKey: [VOCAB_KEYS.known, learnerId, chapter],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId && chapter > 0,
    queryFn: async ({ signal }) =>
      parseKnownWords(await api(`/v1/learners/${learnerId}/vocab/known?chapter=${chapter}`, { signal })),
  });

/** UUID v4 for review idempotency; Hermes versions without randomUUID use a UUID-shaped fallback. */
export function createReviewRequestId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export function useReviewWord(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { lemma: string; rating: WordRating; requestId: string; date?: string }) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const date = input.date ?? localDate();
      const path = `/v1/learners/${learnerId}/vocab/words/${encodeURIComponent(input.lemma)}/review`;
      const body = { rating: input.rating, date, request_id: input.requestId };
      const { result: j } = await writeOrQueue<Record<string, unknown>>(
        { type: 'vocab_word_review', path, method: 'POST', body, learnerId, requestId: input.requestId },
        () => api(path, { method: 'POST', body }),
        {},
      );
      return parseWordReview(j);
    },
    onSuccess: (_result, input) => {
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.due, learnerId] });
      void qc.invalidateQueries({ queryKey: ['reviews-due', learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.summary, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.words, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.word, learnerId, input.lemma] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.path, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.known, learnerId] });
    },
  });
}

/** Adds a word to practice from the place the learner tapped it; never resets an existing word. */
export function useStartWord(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { lemma: string; example: string; date?: string }): Promise<VocabWordState> => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      return parseVocabWord(
        await api(`/v1/learners/${learnerId}/vocab/words/${encodeURIComponent(input.lemma)}/start`, {
          method: 'POST',
          body: { example: input.example, date: input.date ?? localDate() },
        }),
      );
    },
    onSuccess: (_result, input) => {
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.summary, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.words, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.word, learnerId, input.lemma] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.path, learnerId] });
      void qc.invalidateQueries({ queryKey: [VOCAB_KEYS.due, learnerId] });
      void qc.invalidateQueries({ queryKey: ['reviews-due', learnerId] });
    },
  });
}
