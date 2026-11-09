import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { haptics } from '../../haptics';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import {
  nextStatus,
  parseAyahProgress,
  targetLabel,
  useReview,
  useSaveTarget,
  useSetAyahStatus,
  type AyahProgress,
  type Target,
} from '../hifz';
import { parseHifzSummary } from '../parse';
import type { Chapter, HifzSummary } from '../types';

jest.mock('../client', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, code?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { api: jest.fn(), ApiError };
});
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;
let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
});
afterEach(() => qc.clear());

describe('parsing', () => {
  it('parses a hifz row and defaults a missing status to memorized', () => {
    expect(
      parseAyahProgress({ verse_key: '67:1', chapter: 67, juz: 29, next_review_on: '2026-11-10' }),
    ).toEqual({ verseKey: '67:1', chapter: 67, juz: 29, status: 'memorized', nextReviewOn: '2026-11-10' });
    expect(parseAyahProgress({ verse_key: '1:1', chapter: 1, juz: 1, status: 'learning' }).status).toBe(
      'learning',
    );
  });

  it('parses the summary with learning and memorized totals', () => {
    const s = parseHifzSummary({
      chapters: [
        { chapter: 1, learning: 2, memorized: 5, last_reviewed_at: '2026-11-01T00:00:00Z' },
        { chapter: 2, learning: 1, memorized: 0 },
      ],
      juzs: [{ juz: 1, learning: 3, memorized: 5 }],
    });
    expect(s.memorized).toBe(5);
    expect(s.learning).toBe(3);
    expect(s.chapters[1].lastReviewedAt).toBe('2026-11-01T00:00:00Z');
    expect(s.juzs[1].memorized).toBe(5);
  });
});

describe('helpers', () => {
  const chapters = [
    { id: 67, nameSimple: 'Al-Mulk' },
    { id: 114, nameSimple: 'An-Nas' },
  ] as Chapter[];
  const surahs: Target = { scope: 'surahs', juz: null, fromChapter: 67, toChapter: 114, weeklyPace: null };

  it('labels a juz target', () => {
    expect(targetLabel({ ...surahs, scope: 'juz', juz: 30, fromChapter: null, toChapter: null }, chapters)).toBe(
      'Juz 30',
    );
  });
  it('labels a surah range with names', () => {
    expect(targetLabel(surahs, chapters)).toBe('Al-Mulk – An-Nas');
  });
  it('falls back to numbers while names are not loaded', () => {
    expect(targetLabel(surahs, [])).toBe('Surah 67 – Surah 114');
  });
  it('cycles statuses', () => {
    expect(nextStatus('new')).toBe('learning');
    expect(nextStatus('learning')).toBe('memorized');
    expect(nextStatus('memorized')).toBe('new');
  });
});

describe('useSetAyahStatus', () => {
  const list: AyahProgress[] = [
    { verseKey: '67:1', chapter: 67, juz: 29, status: 'new', nextReviewOn: null },
  ];
  const summary: HifzSummary = { memorized: 0, learning: 0, chapters: {}, juzs: {} };

  it('updates optimistically and posts the Flutter body', async () => {
    qc.setQueryData(['hifz', 'L'], list);
    qc.setQueryData(['hifz-summary', 'L'], summary);
    let release: () => void = () => {};
    apiMock.mockReturnValue(new Promise<void>((r) => (release = r)));
    const { result } = await renderHook(() => useSetAyahStatus('L'), { wrapper });
    await act(async () => {
      result.current.mutate({ status: 'learning', items: [{ verseKey: '67:1', juz: 29 }] });
    });
    await waitFor(() => expect(qc.getQueryData<AyahProgress[]>(['hifz', 'L'])?.[0].status).toBe('learning'));
    expect(qc.getQueryData<HifzSummary>(['hifz-summary', 'L'])?.learning).toBe(1);
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe('/v1/learners/L/hifz');
    expect(init.method).toBe('POST');
    expect(init.body).toEqual({
      status: 'learning',
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      items: [{ verse_key: '67:1', juz: 29 }],
    });
    await act(async () => release());
  });

  it('rolls back and warns on error', async () => {
    qc.setQueryData(['hifz', 'L'], list);
    qc.setQueryData(['hifz-summary', 'L'], summary);
    apiMock.mockRejectedValue(new Error('boom'));
    const { result } = await renderHook(() => useSetAyahStatus('L'), { wrapper });
    await act(async () => {
      result.current.mutate({ status: 'memorized', items: [{ verseKey: '67:1', juz: 29 }] });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData<AyahProgress[]>(['hifz', 'L'])).toEqual(list);
    expect(qc.getQueryData(['hifz-summary', 'L'])).toEqual(summary);
    expect(haptics.warn).toHaveBeenCalled();
  });
});

describe('useReview', () => {
  it('sends result hard with the local date and invalidates due and summary', async () => {
    apiMock.mockResolvedValue({});
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useReview('L'), { wrapper });
    await act(async () => {
      result.current.mutate({ verseKey: '67:1', good: false });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe('/v1/learners/L/hifz/67:1/review');
    expect(init.body).toEqual({ result: 'hard', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    const keys = spy.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey[0]);
    expect(keys).toEqual(expect.arrayContaining(['hifz-due', 'hifz-summary']));
  });
});

describe('useSaveTarget', () => {
  it('sends the snake_case body and caches the answer', async () => {
    apiMock.mockResolvedValue({
      target: { scope: 'surahs', juz: null, from_chapter: 67, to_chapter: 114, weekly_pace: 5 },
      progress: { total: 100, memorized: 10, this_week: 2, pace_status: 'behind' },
    });
    const { result } = await renderHook(() => useSaveTarget('L'), { wrapper });
    await act(async () => {
      result.current.mutate({ scope: 'surahs', juz: null, fromChapter: 67, toChapter: 114, weeklyPace: 5 });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe('/v1/learners/L/hifz/target');
    expect(init).toEqual({
      method: 'PUT',
      body: { scope: 'surahs', from_chapter: 67, to_chapter: 114, weekly_pace: 5 },
    });
    expect(result.current.data?.progress).toEqual({
      total: 100,
      memorized: 10,
      thisWeek: 2,
      paceStatus: 'behind',
    });
  });

  it('surfaces a 400 as an ApiError with the server message', async () => {
    const { ApiError } = jest.requireMock('../client');
    apiMock.mockRejectedValue(new ApiError(400, 'bad_request', 'from_chapter must not exceed to_chapter'));
    const { result } = await renderHook(() => useSaveTarget('L'), { wrapper });
    await act(async () => {
      result.current.mutate({ scope: 'surahs', juz: null, fromChapter: 9, toChapter: 3, weeklyPace: null });
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe('from_chapter must not exceed to_chapter');
    expect((result.current.error as unknown as { status: number }).status).toBe(400);
  });
});
