import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import {
  coveragePercent,
  parseQuiz,
  parseVocabSummary,
  parseVocabWord,
  parseWords,
  useAnswerWord,
  useStartWord,
  useVocabWord,
  useQuizQuestions,
  useVocabSummary,
  useVocabWords,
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
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  apiMock.mockReset();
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
});
