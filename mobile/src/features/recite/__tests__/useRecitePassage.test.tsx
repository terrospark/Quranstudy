import { renderHook } from '@testing-library/react-native';
import { useHifz, useHifzDue } from '../../../api/hifz';
import { useActiveLearnerId, useChapters, useMe, useVerseRange } from '../../../api/queries';
import { useRecitePassage } from '../useRecitePassage';
import { useReciteChoice } from '../reciteChoice';

jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useMe: jest.fn(),
  useChapters: jest.fn(),
  useVerseRange: jest.fn(),
}));
jest.mock('../../../api/hifz', () => ({ useHifz: jest.fn(), useHifzDue: jest.fn() }));

const BISMI = 'بِسْمِ';
const ALLAH = 'ٱللَّهِ';
const word = (position: number, textUthmani: string, charType = 'word') => ({ position, charType, textUthmani });
const verse = (chapter: number, n: number) => ({
  verseKey: `${chapter}:${n}`,
  verseNumber: n,
  words: [word(1, BISMI), word(2, ALLAH), word(3, '١', 'end')],
});
const verses = (chapter: number, count: number) => Array.from({ length: count }, (_, i) => verse(chapter, i + 1));
const mark = (verseKey: string, status = 'memorized') => ({
  verseKey,
  chapter: Number(verseKey.split(':')[0]),
  juz: 1,
  status,
  nextReviewOn: null,
});

const refetch = { progress: jest.fn(), due: jest.fn(), verses: jest.fn() };

function set({ progress = {}, due = {}, text = {} }: { progress?: object; due?: object; text?: object }) {
  (useHifz as jest.Mock).mockReturnValue({ data: [], isError: false, refetch: refetch.progress, ...progress });
  (useHifzDue as jest.Mock).mockReturnValue({ data: [], isError: false, refetch: refetch.due, ...due });
  (useVerseRange as jest.Mock).mockImplementation((chapter: number) => ({
    data: chapter > 0 ? verses(chapter, 12) : undefined,
    isError: false,
    refetch: refetch.verses,
    ...text,
  }));
}

beforeEach(() => {
  jest.clearAllMocks();
  useReciteChoice.setState({ chapter: null, amount: null });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useMe as jest.Mock).mockReturnValue({ isLoading: false });
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 1, nameSimple: 'Al-Fatihah' }, { id: 67, nameSimple: 'Al-Mulk' }] });
});

it('is loading until the learner’s memorizing arrives, and asks for no surah meanwhile', async () => {
  set({ progress: { data: undefined } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current).toMatchObject({ status: 'loading', passage: null });
  expect(useVerseRange).toHaveBeenLastCalledWith(0, 0, 0);
});

it('is loading while it is not yet known who is using the app', async () => {
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  (useMe as jest.Mock).mockReturnValue({ isLoading: true });
  set({});
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current).toMatchObject({ status: 'loading', passage: null });
  expect(useVerseRange).toHaveBeenLastCalledWith(0, 0, 0);
});

it('is loading until the surah text arrives', async () => {
  set({ text: { data: undefined } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current).toMatchObject({ status: 'loading', passage: null });
});

it('gives the passage with each word exactly as the API sent it, without the ayah marker', async () => {
  set({ progress: { data: [mark('67:2'), mark('67:3', 'learning')] }, due: { data: [mark('67:2')] } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(useVerseRange).toHaveBeenLastCalledWith(67, 2, 3);
  expect(result.current.status).toBe('ready');
  expect(result.current.passage).toEqual({
    chapter: 67,
    surahName: 'Al-Mulk',
    from: 2,
    to: 3,
    ayat: [
      { verseKey: '67:2', number: 2, words: [{ text: BISMI, key: '67:2:1' }, { text: ALLAH, key: '67:2:2' }] },
      { verseKey: '67:3', number: 3, words: [{ text: BISMI, key: '67:3:1' }, { text: ALLAH, key: '67:3:2' }] },
    ],
  });
  expect(result.current.passage?.ayat[0].words[0].text).toBe(BISMI);
});

it('names the surah by its number until the surah list loads', async () => {
  (useChapters as jest.Mock).mockReturnValue({ data: undefined });
  set({});
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current.passage?.surahName).toBe('Surah 1');
});

it('gives a guest Al-Fatihah without waiting for any progress', async () => {
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  set({ progress: { data: undefined }, due: { data: undefined } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(useVerseRange).toHaveBeenLastCalledWith(1, 1, 7);
  expect(result.current).toMatchObject({ status: 'ready', passage: { chapter: 1, from: 1, to: 7, surahName: 'Al-Fatihah' } });
  expect(result.current.passage?.ayat).toHaveLength(7);
});

it('reports an error when the surah text fails, and retries it', async () => {
  set({ text: { data: undefined, isError: true } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current).toMatchObject({ status: 'error', passage: null });
  result.current.retry();
  expect(refetch.verses).toHaveBeenCalledTimes(1);
  expect(refetch.progress).not.toHaveBeenCalled();
});

it('reports an error when the memorizing fails, and retries only what failed', async () => {
  set({ progress: { data: undefined, isError: true } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current).toMatchObject({ status: 'error', passage: null });
  result.current.retry();
  expect(refetch.progress).toHaveBeenCalledTimes(1);
  expect(refetch.due).not.toHaveBeenCalled();
  expect(refetch.verses).not.toHaveBeenCalled();
});

it('is an error, not an empty passage, when the surah text lacks the ayat asked for', async () => {
  set({ progress: { data: [mark('67:40')] }, due: { data: [mark('67:40')] } });
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current).toMatchObject({ status: 'error', passage: null });
});

it('recites from the surah the learner chose', async () => {
  set({ due: { data: [mark('67:1')] } });
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 1, nameSimple: 'Al-Fatihah', versesCount: 7 }, { id: 67, nameSimple: 'Al-Mulk', versesCount: 30 }] });
  useReciteChoice.setState({ chapter: 1 });
  const { result } = await renderHook(() => useRecitePassage());
  expect(useVerseRange).toHaveBeenLastCalledWith(1, 1, 7);
  expect(result.current.passage).toMatchObject({ chapter: 1, surahName: 'Al-Fatihah', from: 1, to: 7 });
});

it('waits for the surah list before cutting a chosen surah', async () => {
  set({});
  (useChapters as jest.Mock).mockReturnValue({ data: undefined, isError: false });
  useReciteChoice.setState({ chapter: 2 });
  const { result } = await renderHook(() => useRecitePassage());
  expect(result.current.status).toBe('loading');
  expect(useVerseRange).toHaveBeenLastCalledWith(0, 0, 0);
});

describe('with an amount of the learner’s own', () => {
  const BAQARAH = { id: 2, nameSimple: 'Al-Baqarah', versesCount: 286 };
  const ranged = (chapter: number, from: number, to: number) => ({
    data: chapter > 0 ? Array.from({ length: to - from + 1 }, (_, i) => verse(chapter, from + i)) : undefined,
    isError: false,
    refetch: refetch.verses,
  });
  beforeEach(() => {
    set({ due: { data: [mark('2:5')] } });
    (useVerseRange as jest.Mock).mockImplementation(ranged);
    (useChapters as jest.Mock).mockReturnValue({ data: [BAQARAH], isError: false });
  });

  it('gives that many ayat, asking for the same block of the surah whatever the count', async () => {
    useReciteChoice.setState({ amount: { unit: 'ayat', count: 12 } });
    const { result } = await renderHook(() => useRecitePassage());
    expect(result.current.passage).toMatchObject({ chapter: 2, from: 5, to: 16 });
    expect(result.current.passage?.ayat).toHaveLength(12);
    expect(result.current.chosen).toMatchObject({ count: 12, max: 50 });
    expect(useVerseRange).toHaveBeenLastCalledWith(2, 1, 50);
  });

  it('asks for the next block too when the passage runs into it', async () => {
    useReciteChoice.setState({ amount: { unit: 'ayat', count: 50 } });
    await renderHook(() => useRecitePassage());
    expect(useVerseRange).toHaveBeenLastCalledWith(2, 1, 100);
  });

  it('knows the ayat asked for before their words arrive', async () => {
    (useVerseRange as jest.Mock).mockReturnValue({ data: undefined, isError: false });
    useReciteChoice.setState({ amount: { unit: 'pages', count: 1 } });
    const { result } = await renderHook(() => useRecitePassage());
    expect(result.current).toMatchObject({ status: 'loading', passage: null, range: { chapter: 2, from: 1, to: 5 } });
  });

  it('waits for the surah list, and reports it when that fails', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, isError: false });
    useReciteChoice.setState({ amount: { unit: 'ayat', count: 3 } });
    const waiting = await renderHook(() => useRecitePassage());
    expect(waiting.result.current.status).toBe('loading');
    expect(useVerseRange).toHaveBeenLastCalledWith(0, 0, 0);
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, isError: true });
    const failed = await renderHook(() => useRecitePassage());
    expect(failed.result.current.status).toBe('error');
  });

  it('another surah keeps the amount but not the start; the suggestion clears both', () => {
    const { choose, setAmount } = useReciteChoice.getState();
    setAmount({ unit: 'ayat', count: 4, from: { chapter: 2, verse: 6 } });
    choose(67);
    expect(useReciteChoice.getState()).toMatchObject({ chapter: 67, amount: { unit: 'ayat', count: 4 } });
    expect(useReciteChoice.getState().amount?.from).toBeUndefined();
    choose(null);
    expect(useReciteChoice.getState()).toMatchObject({ chapter: null, amount: null });
  });
});
