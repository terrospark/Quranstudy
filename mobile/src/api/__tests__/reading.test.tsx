import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import { parseReadingStats } from '../parse';
import { chapterReads, recentReads, useLogReadingTime, useReadingStats } from '../reading';
import { TOTAL_AYAT, type ReadingStats } from '../types';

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
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

const WIRE = {
  ayat_read: 9,
  points: 1230,
  seconds: 600,
  chapters: [
    { chapter: 2, read: 4, last_verse: 4, last_date: '2026-11-10' },
    { chapter: 1, read: 5, last_verse: 5, last_date: '2026-11-12' },
  ],
};

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  apiMock.mockReset();
});

describe('parseReadingStats', () => {
  it('reads the server shape and falls back to zeros', () => {
    expect(parseReadingStats(WIRE)).toEqual({
      ayatRead: 9,
      points: 1230,
      seconds: 600,
      chapters: [
        { chapter: 2, read: 4, lastVerse: 4, lastDate: '2026-11-10' },
        { chapter: 1, read: 5, lastVerse: 5, lastDate: '2026-11-12' },
      ],
    });
    expect(parseReadingStats({})).toEqual({ ayatRead: 0, points: null, seconds: 0, chapters: [] });
    expect(parseReadingStats({ ...WIRE, points: null }).points).toBeNull();
    expect(TOTAL_AYAT).toBe(6236);
  });
});

describe('useReadingStats', () => {
  it('is disabled without a learner and fetches with one', async () => {
    const off = await renderHook(() => useReadingStats(null), { wrapper });
    expect(off.result.current.fetchStatus).toBe('idle');
    apiMock.mockResolvedValueOnce(WIRE);
    const on = await renderHook(() => useReadingStats('L1'), { wrapper });
    await waitFor(() => expect(on.result.current.data?.ayatRead).toBe(9));
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/L1/reading/stats', expect.anything());
  });
});

describe('useLogReadingTime', () => {
  it('posts the seconds with today and refreshes the stats', async () => {
    qc.setQueryData(['reading-stats', 'L1'], parseReadingStats(WIRE));
    apiMock.mockResolvedValueOnce({ date: '2026-11-12', seconds: 90 });
    const { result } = await renderHook(() => useLogReadingTime('L1'), { wrapper });
    await act(async () => result.current.mutate(90));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/L1/reading/time', {
      method: 'POST',
      body: {
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        seconds: 90,
        request_id: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      },
    });
    expect(qc.getQueryState(['reading-stats', 'L1'])?.isInvalidated).toBe(true);
  });
});

describe('recentReads and chapterReads', () => {
  const stats: ReadingStats = parseReadingStats(WIRE);
  it('orders recent by last date, newest first, and maps by chapter', () => {
    expect(recentReads(stats).map((c) => c.chapter)).toEqual([1, 2]);
    expect(recentReads(stats, 1)).toHaveLength(1);
    expect(recentReads(undefined)).toEqual([]);
    expect(chapterReads(stats).get(2)?.lastVerse).toBe(4);
    expect(chapterReads(undefined).size).toBe(0);
  });
});
