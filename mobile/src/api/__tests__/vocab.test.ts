import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import { localDate } from '../queries';
import {
  createReviewRequestId,
  coveragePercent,
  parseQuiz,
  parseKnownWords,
  parseVocabDue,
  parseVocabSummary,
  parseVocabWord,
  parseWordPath,
  parseWordReview,
  parseWords,
  useAnswerWord,
  useKnownWords,
  useReviewWord,
  useSetNewWordsPerDay,
  useStartWord,
  useVocabWord,
  useVocabDue,
  useQuizQuestions,
  useVocabSummary,
  useVocabWords,
  useWordPath,
  VOCAB_KEYS,
} from '../vocab';

jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;
let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);

beforeEach(() => {
  qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  apiMock.mockReset();
});

afterEach(() => {
  cleanup();
  qc.clear();
});

describe('parsers', () => {
  it('summary: the server shape, with zeros for anything missing', () => {
    expect(parseVocabSummary({ mastered: 3, learning: 5, remaining: 488, total: 496, due: 2 })).toEqual({
      mastered: 3,
      learning: 5,
      remaining: 488,
      total: 496,
      due: 2,
      coverage: { mastered: 0, learning: 0 },
    });
    expect(parseVocabSummary({ coverage: { mastered: 0.4, learning: 0.2 } })).toEqual({
      mastered: 0,
      learning: 0,
      remaining: 0,
      total: 0,
      due: 0,
      coverage: { mastered: 0.4, learning: 0.2 },
    });
    expect(parseVocabSummary({})).toEqual({
      mastered: 0,
      learning: 0,
      remaining: 0,
      total: 0,
      due: 0,
      coverage: { mastered: 0, learning: 0 },
    });
  });

  it('quiz: keeps questions whole and drops malformed ones', () => {
    const q = {
      lemma: 'رَحْمَة',
      location: '2:2:1',
      pos: 'N',
      gloss: 'mercy',
      prompt: 'رَحْمَة',
      options: ['mercy', 'light', 'book', 'guidance'],
      answer: 0,
      state: 'new',
    };
    expect(parseQuiz({ questions: [q, { lemma: 'x' }] })).toEqual([{ ...q, state: 'new' }]);
    expect(parseQuiz({})).toEqual([]);
    expect(parseQuiz({ questions: [{ ...q, state: 'odd' }] })[0]!.state).toBe('new');
  });

  it('words: a page with its cursor and total', () => {
    const w = { lemma: 'كِتَاب', gloss: 'book', pos: 'N', state: 'learning', streak: 1, due_on: '2026-11-13', example: '2:1:1', occurrences: 23 };
    expect(parseWords({ words: [w], next: '23|كِتَاب', total: 9, topShare: 0.25 })).toEqual({
      words: [{ lemma: 'كِتَاب', gloss: 'book', pos: 'N', state: 'learning', streak: 1, dueOn: '2026-11-13', example: '2:1:1', occurrences: 23 }],
      next: '23|كِتَاب',
      total: 9,
      topShare: 0.25,
    });
    expect(parseWords({ words: [{ lemma: 'x' }] })).toEqual({
      words: [{ lemma: 'x', gloss: '', pos: '', state: 'new', streak: 0, dueOn: null, example: '', occurrences: 0 }],
      next: null,
      total: 0,
      topShare: 0,
    });
    expect(parseWords({})).toEqual({ words: [], next: null, total: 0, topShare: 0 });
  });

  it('one word: reads its saved state and has a safe new-word fallback', () => {
    expect(parseVocabWord({ lemma: 'رَحْمَة', state: 'learning', streak: 0, due_on: '2026-11-16', example: '2:5:1' })).toEqual({
      lemma: 'رَحْمَة', state: 'learning', streak: 0, dueOn: '2026-11-16', example: '2:5:1',
    });
    expect(parseVocabWord(null)).toEqual({ lemma: '', state: 'new', streak: 0, dueOn: null, example: null });
  });

  it('word path: parses stage coverage, ranked items, cursors, and malformed values safely', () => {
    const item = {
      lemma: 'رَحْمَة',
      root: 'ر ح م',
      pos: 'N',
      gloss: 'mercy',
      occurrences: 114,
      surah_spread: 35,
      example: '1:1:3',
      verse_key: '1:1',
      state: 'learning',
      due_on: '2026-11-18',
      group_key: 'ر ح م',
    };
    expect(parseWordPath({
      stage: 50,
      stages: [{ count: 50, coverage: 0.31, unlocked: true, completed: false }],
      total: 520,
      stage_total: 50,
      next: 50,
      items: [item, { lemma: '' }],
    })).toEqual({
      stage: 50,
      newWordsPerDay: 10,
      remainingToday: 10,
      stages: [{ count: 50, coverage: 0.31, unlocked: true, completed: false }],
      total: 520,
      stageTotal: 50,
      next: 50,
      items: [{
        lemma: 'رَحْمَة',
        root: 'ر ح م',
        pos: 'N',
        gloss: 'mercy',
        occurrences: 114,
        surahSpread: 35,
        example: '1:1:3',
        verseKey: '1:1',
        state: 'learning',
        dueOn: '2026-11-18',
        groupKey: 'ر ح م',
      }],
    });
    expect(
      parseWordPath({ stages: [{ coverage: 5 }], items: [{ lemma: 'x', state: 'invalid' }] }),
    ).toMatchObject({
      newWordsPerDay: 10,
      remainingToday: 10,
      items: [{ lemma: 'x', state: 'new', root: null, dueOn: null }],
    });
  });

  it('due, review result, known lemmas, and review request UUID parsers', () => {
    expect(parseVocabDue({
      date: '2026-11-17',
      due: [
        {
          item_type: 'word',
          key: 'كتب',
          lemma: 'كتب',
          gloss: 'write',
          example: '2:1:1',
          due_on: '2026-11-16',
          stability: 3.2,
          difficulty: 5.1,
          nextIntervals: { again: '10m', hard: '1d', good: '3d', easy: '2mo' },
        },
        { item_type: 'ayah', key: '2:1', lemma: 'non-word' },
      ],
    })).toEqual({
      date: '2026-11-17',
      due: [{
        itemType: 'word',
        key: 'كتب',
        lemma: 'كتب',
        gloss: 'write',
        example: '2:1:1',
        dueOn: '2026-11-16',
        stability: 3.2,
        difficulty: 5.1,
        nextIntervals: { again: '10m', hard: '1d', good: '3d', easy: '2mo' },
      }],
    });
    expect(parseVocabDue({ due: [{ lemma: 'x', stability: null }] }).due[0]).toMatchObject({
      lemma: 'x',
      stability: null,
      difficulty: null,
      nextIntervals: { again: '', hard: '', good: '', easy: '' },
    });
    expect(parseWordReview({
      item_type: 'word', key: 'كتب', rating: 'easy', state: 'mastered', stability: 22,
      difficulty: 4, due_on: '2026-12-09', last_reviewed_at: 'now', scheduled_days: 21, reps: 3, lapses: 0,
    })).toEqual({
      itemType: 'word', key: 'كتب', rating: 'easy', state: 'mastered', stability: 22,
      difficulty: 4, dueOn: '2026-12-09', lastReviewedAt: 'now', scheduledDays: 21, reps: 3, lapses: 0,
    });
    expect(parseKnownWords({ chapter: 2, lemmas: ['كتب', 2, 'رحم'] })).toEqual({ chapter: 2, lemmas: ['كتب', 'رحم'] });
    expect(parseKnownWords({})).toEqual({ chapter: null, lemmas: [] });
    expect(createReviewRequestId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('coveragePercent', () => {
  it('two decimals of mastered over total', () => {
    expect(coveragePercent({ mastered: 225, learning: 0, remaining: 0, total: 4745, due: 0, coverage: { mastered: 0, learning: 0 } })).toBe('4.74%');
    expect(coveragePercent({ mastered: 0, learning: 0, remaining: 4738, total: 4738, due: 0, coverage: { mastered: 0, learning: 0 } })).toBe('0.00%');
    expect(coveragePercent({ mastered: 0, learning: 0, remaining: 0, total: 0, due: 0, coverage: { mastered: 0, learning: 0 } })).toBe('0.00%');
  });
});

describe('hooks', () => {
  it('useVocabSummary waits for a learner and reads the summary route', async () => {
    const off = await renderHook(() => useVocabSummary(null), { wrapper });
    expect(off.result.current.fetchStatus).toBe('idle');
    apiMock.mockResolvedValueOnce({ mastered: 1, learning: 2, remaining: 3, total: 6, due: 1 });
    const on = await renderHook(() => useVocabSummary('L1'), { wrapper });
    await waitFor(() => expect(on.result.current.data?.total).toBe(6));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/L1/vocab/summary');
  });

  it('useQuizQuestions builds the query string and never caches a quiz', async () => {
    apiMock.mockResolvedValueOnce({ questions: [] });
    const h = await renderHook(() => useQuizQuestions('L1', { mode: 'meaning', count: 10, chapter: 2, from: 1, to: 5 }), { wrapper });
    await waitFor(() => expect(h.result.current.data).toEqual([]));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/L1/vocab/quiz?mode=meaning&count=10&chapter=2&from=1&to=5');
    expect(qc.getQueryCache().findAll({ queryKey: ['vocab-quiz'] })[0]!.options.gcTime).toBe(0);
  });

  it('useAnswerWord posts the answer and refreshes the summary and words', async () => {
    apiMock.mockResolvedValueOnce({ lemma: 'كِتَاب', state: 'learning', streak: 1, due_on: '2026-11-13' });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const h = await renderHook(() => useAnswerWord('L1'), { wrapper });
    await act(async () => {
      await h.result.current.mutateAsync({ lemma: 'كِتَاب', correct: true });
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/L1/vocab/answer', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ lemma: 'كِتَاب', correct: true }) }));
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.summary, 'L1'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.words, 'L1'] });
  });

  it('useAnswerWord leaves an offline answer to a caller that keeps its own', async () => {
    const offline = Object.assign(new Error('offline'), { code: 'offline' });
    apiMock.mockRejectedValueOnce(offline);
    const h = await renderHook(() => useAnswerWord('L1'), { wrapper });
    await act(async () => {
      await expect(h.result.current.mutateAsync({ lemma: 'l', correct: true, requestId: 'r', queue: false })).rejects.toBe(offline);
    });
    expect(apiMock.mock.calls[0][1].body).toEqual({ lemma: 'l', correct: true, date: expect.any(String), request_id: 'r' });
  });

  it('reads one word and starts practice with the tapped location', async () => {
    apiMock.mockResolvedValueOnce({ lemma: 'رَحْمَة', state: 'new', streak: 0, due_on: null, example: null });
    const detail = await renderHook(() => useVocabWord('L1', 'رَحْمَة'), { wrapper });
    await waitFor(() => expect(detail.result.current.data?.state).toBe('new'));
    expect(apiMock.mock.calls[0][0]).toBe(`/v1/learners/L1/vocab/words/${encodeURIComponent('رَحْمَة')}`);

    apiMock.mockResolvedValueOnce({ lemma: 'رَحْمَة', state: 'learning', streak: 0, due_on: '2026-11-16', example: '2:5:1' });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const start = await renderHook(() => useStartWord('L1'), { wrapper });
    await act(async () => {
      await start.result.current.mutateAsync({ lemma: 'رَحْمَة', example: '2:5:1' });
    });
    expect(apiMock).toHaveBeenCalledWith(
      `/v1/learners/L1/vocab/words/${encodeURIComponent('رَحْمَة')}/start`,
      expect.objectContaining({ method: 'POST', body: expect.objectContaining({ example: '2:5:1', date: expect.any(String) }) }),
    );
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.summary, 'L1'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.words, 'L1'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.word, 'L1', 'رَحْمَة'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['reviews-due', 'L1'] });
  });

  it('useVocabWords pages by cursor', async () => {
    apiMock.mockResolvedValueOnce({ words: [{ lemma: 'a', gloss: 'x', pos: 'N', state: 'new', streak: 0, due_on: null, example: '1:1:1', occurrences: 1 }], next: '1|a', total: 2, topShare: 0.1 });
    apiMock.mockResolvedValueOnce({ words: [{ lemma: 'b', gloss: 'y', pos: 'N', state: 'new', streak: 0, due_on: null, example: '1:1:2', occurrences: 1 }], next: null, total: 2, topShare: 0.1 });
    const h = await renderHook(() => useVocabWords('L1', { state: 'all', q: 'x', pos: 'N', sort: 'frequency' }), { wrapper });
    await waitFor(() => expect(h.result.current.data?.pages).toHaveLength(1));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/L1/vocab/words?state=all&q=x&pos=N&sort=frequency');
    expect(h.result.current.hasNextPage).toBe(true);
    await act(async () => {
      await h.result.current.fetchNextPage();
    });
    expect(apiMock.mock.calls[1][0]).toBe('/v1/learners/L1/vocab/words?state=all&q=x&pos=N&sort=frequency&cursor=1%7Ca');
    await waitFor(() => expect(h.result.current.hasNextPage).toBe(false));
  });

  it('loads word path pages, due words, and chapter-known lemmas', async () => {
    apiMock.mockResolvedValueOnce({
      stage: 50, stages: [{ count: 50, coverage: 0.2, unlocked: true, completed: false }],
      total: 520, stage_total: 50, next: 25, items: [{ lemma: 'x' }],
    });
    const path = await renderHook(() => useWordPath('L1', 50, 25), { wrapper });
    await waitFor(() => expect(path.result.current.data?.pages[0]?.stageTotal).toBe(50));
    expect(apiMock.mock.calls[0][0]).toBe(
      `/v1/learners/L1/word-path?stage=50&cursor=0&limit=25&date=${localDate()}`,
    );
    expect(path.result.current.hasNextPage).toBe(true);

    apiMock.mockResolvedValueOnce({ date: '2026-11-17', due: [] });
    const due = await renderHook(() => useVocabDue('L1', '2026-11-17'), { wrapper });
    await waitFor(() => expect(due.result.current.data?.date).toBe('2026-11-17'));
    expect(apiMock.mock.calls[1][0]).toBe('/v1/learners/L1/vocab/due?date=2026-11-17&limit=50');

    apiMock.mockResolvedValueOnce({ chapter: 2, lemmas: ['كتب'] });
    const known = await renderHook(() => useKnownWords('L1', 2), { wrapper });
    await waitFor(() => expect(known.result.current.data?.lemmas).toEqual(['كتب']));
    expect(apiMock.mock.calls[2][0]).toBe('/v1/learners/L1/vocab/known?chapter=2');
  });

  it('updates and validates the daily new-word limit, then refreshes the path', async () => {
    apiMock.mockResolvedValueOnce({ settings: { new_words_per_day: 0 } });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const setting = await renderHook(() => useSetNewWordsPerDay('L1'), { wrapper });
    await act(async () => {
      await setting.result.current.mutateAsync(0);
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/L1/settings', {
      method: 'PUT',
      body: { new_words_per_day: 0 },
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.path, 'L1'] });
  });

  it('posts an idempotent word rating and invalidates due data only after success', async () => {
    apiMock.mockResolvedValueOnce({
      item_type: 'word', key: 'كتب', rating: 'good', state: 'learning', stability: 3.2,
      difficulty: 5.1, due_on: '2026-11-20', last_reviewed_at: 'now', scheduled_days: 3, reps: 2, lapses: 0,
    });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const review = await renderHook(() => useReviewWord('L1'), { wrapper });
    await act(async () => {
      await review.result.current.mutateAsync({ lemma: 'كتب', rating: 'good', requestId: 'request-uuid' });
    });
    expect(apiMock).toHaveBeenCalledWith(
      '/v1/learners/L1/vocab/words/%D9%83%D8%AA%D8%A8/review',
      expect.objectContaining({
        method: 'POST',
        body: { rating: 'good', date: expect.any(String), request_id: 'request-uuid' },
      }),
    );
    expect(spy).toHaveBeenCalledWith({ queryKey: [VOCAB_KEYS.due, 'L1'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['reviews-due', 'L1'] });

    apiMock.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await expect(review.result.current.mutateAsync({ lemma: 'كتب', rating: 'again', requestId: 'retry-id' })).rejects.toThrow('offline');
    });
    expect(spy).toHaveBeenCalledTimes(7);
  });
});
