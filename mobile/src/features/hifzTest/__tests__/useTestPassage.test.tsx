import { renderHook } from '@testing-library/react-native';
import { useChapters, useVerses } from '../../../api/queries';
import type { Verse } from '../../../api/types';
import { copy } from '../../../copy';
import { clampRange, useTestPassage } from '../useTestPassage';

jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useVerses: jest.fn() }));

const verse = (n: number) =>
  ({
    verseKey: `67:${n}`,
    verseNumber: n,
    words: [{ position: 1, charType: 'word', textUthmani: `w${n}`, audioUrl: null }],
  }) as unknown as Verse;
const all = Array.from({ length: 30 }, (_, i) => verse(i + 1));
const refetch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 67, nameSimple: 'Al-Mulk' }] });
  (useVerses as jest.Mock).mockReturnValue({ data: all, isError: false, refetch });
});

describe('clampRange', () => {
  it('keeps at most ten ayat and never runs backwards', () => {
    expect(clampRange({ chapter: 67, from: 3, to: 99 })).toEqual({ chapter: 67, from: 3, to: 12 });
    expect(clampRange({ chapter: 67, from: 5, to: 2 })).toEqual({ chapter: 67, from: 5, to: 5 });
    expect(clampRange({ chapter: 67, from: 0, to: 0 })).toEqual({ chapter: 67, from: 1, to: 1 });
  });
});

describe('useTestPassage', () => {
  it('fetches nothing without a range, and is loading', async () => {
    const { result } = await renderHook(() => useTestPassage(null));
    expect(useVerses).toHaveBeenCalledWith(0);
    expect(result.current.status).toBe('loading');
  });

  it('builds the passage from the surah, cut to ten ayat, with the Arabic as the API sent it', async () => {
    const { result } = await renderHook(() => useTestPassage({ chapter: 67, from: 2, to: 30 }));
    expect(result.current.status).toBe('ready');
    const p = result.current.passage!;
    expect(p.surahName).toBe('Al-Mulk');
    expect(p.ayat.map((a) => a.number)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(p.ayat[0].words[0].text).toBe('w2');
  });

  it('names the surah by number until the list arrives', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined });
    const { result } = await renderHook(() => useTestPassage({ chapter: 67, from: 1, to: 1 }));
    expect(result.current.passage?.surahName).toBe(copy.surahNumber(67));
  });

  it('reports an error, and retry asks for the verses again', async () => {
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isError: true, refetch });
    const { result } = await renderHook(() => useTestPassage({ chapter: 67, from: 1, to: 2 }));
    expect(result.current.status).toBe('error');
    result.current.retry();
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
