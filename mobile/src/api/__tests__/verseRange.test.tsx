import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../client';
import { useVerseRange, versePagesFor } from '../queries';

jest.mock('../client', () => ({ api: jest.fn(), ApiError: class extends Error {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../supabase', () => ({}));
jest.mock('../../features/quranLock/sync', () => ({ unlockForToday: jest.fn() }));

const apiMock = api as jest.Mock;

/** What the chapter endpoint sends for one page of 50. */
function page(chapter: number, n: number) {
  const first = (n - 1) * 50 + 1;
  return {
    verses: Array.from({ length: 50 }, (_, i) => ({ id: first + i, verse_key: `${chapter}:${first + i}`, verse_number: first + i, words: [] })),
    pagination: { current_page: n, next_page: n + 1 },
  };
}

async function settle(check: () => boolean) {
  for (let i = 0; i < 50 && !check(); i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

function setup(chapter: number, from: number, to: number) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(() => useVerseRange(chapter, from, to), { wrapper });
}

beforeEach(() => {
  apiMock.mockReset();
  apiMock.mockImplementation(async (path: string) => page(Number(path.split('/')[4]), Number(/page=(\d+)/.exec(path)![1])));
});

describe('versePagesFor', () => {
  it('names the page or two that hold the ayat', () => {
    expect(versePagesFor(1, 7)).toEqual([1]);
    expect(versePagesFor(50, 50)).toEqual([1]);
    expect(versePagesFor(51, 60)).toEqual([2]);
    expect(versePagesFor(45, 54)).toEqual([1, 2]);
    expect(versePagesFor(281, 286)).toEqual([6]);
  });
});

describe('useVerseRange', () => {
  it('asks only for the page holding the passage, and gives just its ayat', async () => {
    const { result } = await setup(2, 255, 257);
    await settle(() => !!result.current.data);
    expect(apiMock.mock.calls.map(([p]) => p)).toEqual([
      '/v1/content/chapters/2/verses?language=en&translations=20&page=6&per_page=50',
    ]);
    expect(result.current.data?.map((v) => v.verseKey)).toEqual(['2:255', '2:256', '2:257']);
  });

  it('asks for both pages at once when the passage crosses a page', async () => {
    const { result } = await setup(2, 48, 52);
    await settle(() => !!result.current.data);
    expect(apiMock).toHaveBeenCalledTimes(2);
    expect(result.current.data?.map((v) => v.verseNumber)).toEqual([48, 49, 50, 51, 52]);
  });

  it('asks for nothing without a passage', async () => {
    await setup(0, 0, 0);
    expect(apiMock).not.toHaveBeenCalled();
  });
});
