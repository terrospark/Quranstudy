import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../../../api/client';
import { ApiError } from '../../../api/errors';
import type { DailyPortionSlice } from '../../../api/types';
import { useReaderPosition } from '../../../state/readerPosition';
import { waitFor } from '../../../test-utils/waitFor';
import { pickRootWord, useSessionRoot } from '../rootPick';

jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apiMock = api as jest.Mock;
const word = (location: string, letters: string | null, occurrences = 5) => ({
  location,
  root: letters ? { letters, occurrences, forms: 1, meaning: [] } : null,
  lemma: null,
  formLabel: 'noun',
  gloss: 'g',
});

describe('pickRootWord', () => {
  it('picks the most frequent root at or above 3 occurrences', () => {
    const picked = pickRootWord([word('1:1:1', 'سمو', 4), word('1:1:2', 'اله', 2700), word('1:1:3', 'رحم', 100)]);
    expect(picked?.location).toBe('1:1:2');
  });

  it('breaks ties by order', () => {
    expect(pickRootWord([word('1:1:1', 'سمو', 9), word('1:1:2', 'اله', 9)])?.location).toBe('1:1:1');
  });

  it('returns null when no root has 3 occurrences', () => {
    expect(pickRootWord([word('1:1:1', 'سمو', 2), word('1:1:2', 'اله', 1)])).toBeNull();
    expect(pickRootWord([])).toBeNull();
  });

  it('ignores words without a root', () => {
    expect(pickRootWord([word('1:1:1', null), word('1:1:2', 'اله', 50)])?.location).toBe('1:1:2');
  });
});

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
const portion = (keys: string[]): DailyPortionSlice => ({
  from: keys[0]!,
  to: keys[keys.length - 1]!,
  keys,
  total: keys.length,
  done: [],
  remaining: keys.length,
});

beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  useReaderPosition.setState({ lastReaderPath: null });
});
afterEach(() => qc.clear());

describe('useSessionRoot', () => {
  it('picks across the first ten ayat of the portion, one request per ayah', async () => {
    const keys = Array.from({ length: 12 }, (_, i) => `67:${i + 1}`);
    apiMock.mockImplementation(async (path: string) => {
      const key = path.split('/ayah/')[1];
      return { verseKey: key, words: [word(`${key}:1`, key === '67:4' ? 'قول' : 'سمو', key === '67:4' ? 1700 : 50)] };
    });
    const { result } = await renderHook(() => useSessionRoot(portion(keys)), { wrapper });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current).toMatchObject({ location: '67:4:1', verseKey: '67:4', unavailable: false });
    expect(apiMock).toHaveBeenCalledTimes(10);
  });

  it('is unavailable when every ayah lookup fails', async () => {
    apiMock.mockRejectedValue(new ApiError(503, 'roots_unavailable'));
    const { result } = await renderHook(() => useSessionRoot(portion(['67:1', '67:2'])), { wrapper });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current).toMatchObject({ location: null, unavailable: true });
  });

  it('is unavailable when no word qualifies', async () => {
    apiMock.mockResolvedValue({ verseKey: '67:1', words: [word('67:1:1', 'سمو', 2)] });
    const { result } = await renderHook(() => useSessionRoot(portion(['67:1'])), { wrapper });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.unavailable).toBe(true);
  });

  it('without a portion uses the root of the day for the reading place', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=3' });
    apiMock.mockResolvedValue({
      letters: 'اجر',
      meaning: [],
      words: [{ location: '67:12:8', gloss: 'a reward' }],
    });
    const { result } = await renderHook(() => useSessionRoot(null), { wrapper });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current).toMatchObject({ location: '67:12:8', verseKey: '67:12', unavailable: false });
    expect(apiMock.mock.calls[0]![0]).toMatch(/^\/v1\/roots\/of-the-day\?date=\d{4}-\d{2}-\d{2}&chapter=67$/);
  });
});
