import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import { ApiError } from '../errors';
import {
  isRootsUnavailable,
  parseLemma,
  parseLemmaOccurrences,
  parseAyahRoots,
  parseRoot,
  parseRootOfTheDay,
  parseWordGrammar,
  parseWordRoot,
  useAyahRoots,
  useLemma,
  useLemmaOccurrences,
  useRoot,
  useRootOfTheDay,
  useWordGrammar,
  useWordRoot,
} from '../roots';

jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('../supabase', () => ({}));

const apiMock = api as jest.Mock;
const HMD = 'حمد';

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => qc.clear());

describe('parsers never throw', () => {
  it('parseWordRoot reads a root, and falls back on bad input', () => {
    expect(
      parseWordRoot({
        location: '1:2:1',
        root: {
          letters: HMD,
          occurrences: 68,
          forms: 16,
          meaning: ['praise', 'praised'],
        },
        lemma: 'حَمْد',
        formLabel: 'noun',
        gloss: 'All praises',
      }),
    ).toEqual({
      location: '1:2:1',
      root: {
        letters: HMD,
        occurrences: 68,
        forms: 16,
        meaning: ['praise', 'praised'],
      },
      lemma: 'حَمْد',
      formLabel: 'noun',
      gloss: 'All praises',
    });
    expect(parseWordRoot({ location: '1:1:1', root: null, formLabel: 'word' }).root).toBeNull();
    const bad = parseWordRoot('nonsense');
    expect(bad).toEqual({
      location: '',
      root: null,
      lemma: null,
      formLabel: 'word',
      gloss: null,
    });
    expect(parseWordRoot({ root: { letters: 5, meaning: 'x' } }).root).toBeNull();
  });

  it('parseRoot groups forms', () => {
    const r = parseRoot({
      letters: HMD,
      occurrences: 2,
      meaning: ['praise'],
      forms: [
        {
          lemma: 'حَمْد',
          formLabel: 'noun',
          gloss: 'praise',
          count: 2,
          occurrences: [{ location: '1:2:1', verseKey: '1:2' }, { bad: true }],
        },
      ],
    });
    expect(r.forms[0]!.occurrences).toEqual([{ location: '1:2:1', verseKey: '1:2' }]);
    expect(parseRoot(null)).toEqual({
      letters: '',
      occurrences: 0,
      meaning: [],
      forms: [],
    });
  });

  it('parseRootOfTheDay reads three words', () => {
    expect(
      parseRootOfTheDay({
        letters: HMD,
        meaning: ['praise'],
        words: [{ location: '1:2:1', gloss: 'All praises' }],
      }),
    ).toEqual({
      letters: HMD,
      meaning: ['praise'],
      words: [{ location: '1:2:1', gloss: 'All praises' }],
    });
  });

  it('parses word grammar and falls back safely', () => {
    expect(
      parseWordGrammar({
        location: '1:2:1',
        lemma: 'حَمْد',
        pos: 'noun',
        verbForm: null,
        aspect: null,
        person: null,
        gender: 'masculine',
        number: 'singular',
        mood: null,
        voice: null,
        case: 'nominative',
        state: 'definite',
        participle: null,
        verbalNoun: false,
        prefixes: [],
        suffixes: [],
        line: 'Noun · masculine singular · nominative · definite',
      }),
    ).toMatchObject({
      location: '1:2:1',
      lemma: 'حَمْد',
      case: 'nominative',
      line: 'Noun · masculine singular · nominative · definite',
    });
    expect(parseWordGrammar(null).aspect).toBeNull();
  });

  it('parses same-lemma occurrences and paradigm forms', () => {
    expect(
      parseLemma({
        lemma: 'كَتَبَ',
        count: 3,
        occurrences: [{ location: '2:1:1', verseKey: '2:1' }],
        paradigm: [
          {
            aspect: 'imperfect',
            person: '3rd person',
            gender: 'masculine',
            number: 'plural',
            voice: 'active',
            count: 2,
            occurrences: [{ location: '2:3:5', verseKey: '2:3' }],
          },
          { aspect: 'unknown', count: 9 },
        ],
      }),
    ).toEqual({
      lemma: 'كَتَبَ',
      count: 3,
      occurrences: [{ location: '2:1:1', verseKey: '2:1' }],
      paradigm: [
        {
          aspect: 'imperfect',
          person: '3rd person',
          gender: 'masculine',
          number: 'plural',
          voice: 'active',
          count: 2,
          occurrences: [{ location: '2:3:5', verseKey: '2:3' }],
        },
      ],
    });
  });

  it('parses paged lemma occurrences and their full surah counts', () => {
    expect(
      parseLemmaOccurrences({
        lemma: 'رَحْمَة',
        total: 12,
        next: '1',
        occurrences: [
          {
            chapter: 2,
            verse: 2,
            chapterCount: 12,
            location: '2:2:1',
            word: 'رَحْمَة',
            gloss: 'mercy',
            translation: null,
          },
          { bad: true },
        ],
      }),
    ).toEqual({
      lemma: 'رَحْمَة',
      total: 12,
      next: '1',
      occurrences: [
        {
          chapter: 2,
          verse: 2,
          chapterCount: 12,
          location: '2:2:1',
          word: 'رَحْمَة',
          gloss: 'mercy',
          translation: null,
        },
      ],
    });
    expect(parseLemmaOccurrences(null)).toEqual({ lemma: '', total: 0, next: null, occurrences: [] });
  });
});

describe('ayah roots', () => {
  it('parseAyahRoots reads each word and skips malformed ones', () => {
    const words = parseAyahRoots({
      verseKey: '1:2',
      words: [
        {
          location: '1:2:1',
          root: { letters: HMD, occurrences: 68, forms: 16, meaning: [] },
          formLabel: 'noun',
          gloss: 'All praises',
          lemma: null,
        },
        { location: '1:2:2', root: null, formLabel: 'word', gloss: null, lemma: null },
        'junk',
      ],
    });
    expect(words.map((w) => w.location)).toEqual(['1:2:1', '1:2:2']);
    expect(words[0]!.root?.letters).toBe(HMD);
    expect(words[1]!.root).toBeNull();
    expect(parseAyahRoots(null)).toEqual([]);
  });

  it('useAyahRoots asks once for the whole ayah', async () => {
    apiMock.mockResolvedValue({ verseKey: '1:2', words: [] });
    const { result } = await renderHook(() => useAyahRoots('1:2'), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(apiMock).toHaveBeenCalledWith('/v1/roots/ayah/1:2', expect.anything());
  });
});

describe('isRootsUnavailable', () => {
  it('is true only for a 503 roots_unavailable', () => {
    expect(isRootsUnavailable(new ApiError(503, 'roots_unavailable'))).toBe(true);
    expect(isRootsUnavailable(new ApiError(503, 'upstream_error'))).toBe(false);
    expect(isRootsUnavailable(new ApiError(0, 'offline'))).toBe(false);
    expect(isRootsUnavailable(new Error('x'))).toBe(false);
    expect(isRootsUnavailable(null)).toBe(false);
  });
});

describe('hooks', () => {
  it('useWordRoot asks for the word and parses it', async () => {
    apiMock.mockResolvedValue({
      location: '1:2:1',
      root: null,
      formLabel: 'word',
    });
    const { result } = await renderHook(() => useWordRoot('1:2:1'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(apiMock).toHaveBeenCalledWith('/v1/roots/word/1:2:1', expect.anything());
  });

  it('useWordRoot is idle without a location', async () => {
    const { result } = await renderHook(() => useWordRoot(''), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiMock).not.toHaveBeenCalled();
  });

  it('useWordGrammar requests a location and useLemma URL-encodes Arabic', async () => {
    apiMock.mockResolvedValue({
      location: '1:2:1',
      lemma: 'حَمْد',
      pos: 'noun',
      line: 'Noun',
    });
    const { result } = await renderHook(() => useWordGrammar('1:2:1'), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(apiMock).toHaveBeenCalledWith('/v1/roots/grammar/1:2:1', expect.anything());

    apiMock.mockClear();
    apiMock.mockResolvedValue({ lemma: 'حَمْد', count: 0, occurrences: [], paradigm: null });
    const lemma = await renderHook(() => useLemma('حَمْد'), { wrapper });
    await waitFor(() => expect(lemma.result.current.data).toBeDefined());
    expect(apiMock).toHaveBeenCalledWith(
      `/v1/roots/lemma/${encodeURIComponent('حَمْد')}`,
      expect.anything(),
    );
  });

  it('useLemmaOccurrences pages with an encoded cursor', async () => {
    apiMock.mockResolvedValueOnce({
      lemma: 'حَمْد', total: 2, next: '50',
      occurrences: [{ chapter: 1, verse: 2, chapterCount: 2, location: '1:2:1', word: 'ٱلْحَمْدُ', gloss: 'All praises', translation: null }],
    });
    apiMock.mockResolvedValueOnce({ lemma: 'حَمْد', total: 2, next: null, occurrences: [] });
    const h = await renderHook(() => useLemmaOccurrences('حَمْد'), { wrapper });
    await waitFor(() => expect(h.result.current.data?.pages).toHaveLength(1));
    expect(apiMock.mock.calls[0][0]).toBe(`/v1/roots/lemma/${encodeURIComponent('حَمْد')}/occurrences`);
    await act(async () => {
      await h.result.current.fetchNextPage();
    });
    await waitFor(() => expect(h.result.current.data?.pages).toHaveLength(2));
    expect(apiMock.mock.calls[1][0]).toBe(`/v1/roots/lemma/${encodeURIComponent('حَمْد')}/occurrences?cursor=50`);
  });

  it('useRoot URL-encodes Arabic letters', async () => {
    apiMock.mockResolvedValue({
      letters: HMD,
      occurrences: 1,
      meaning: [],
      forms: [],
    });
    const { result } = await renderHook(() => useRoot(HMD), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(apiMock).toHaveBeenCalledWith(`/v1/roots/${encodeURIComponent(HMD)}`, expect.anything());
  });

  it('useRootOfTheDay sends the date, and the chapter only when there is one', async () => {
    apiMock.mockResolvedValue({ letters: HMD, meaning: [], words: [] });
    await renderHook(() => useRootOfTheDay(67, '2026-11-09'), { wrapper });
    await waitFor(() => expect(apiMock).toHaveBeenCalled());
    expect(apiMock).toHaveBeenLastCalledWith(
      '/v1/roots/of-the-day?date=2026-11-09&chapter=67',
      expect.anything(),
    );
    apiMock.mockClear();
    await renderHook(() => useRootOfTheDay(null, '2026-11-09'), { wrapper });
    await waitFor(() => expect(apiMock).toHaveBeenCalled());
    expect(apiMock).toHaveBeenLastCalledWith('/v1/roots/of-the-day?date=2026-11-09', expect.anything());
  });
});
