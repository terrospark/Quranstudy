import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useVerses } from '../../../api/queries';
import { useReadingStats } from '../../../api/reading';
import type { Chapter, ReadingStats } from '../../../api/types';
import { useAnswerWord, useQuizQuestions, useVocabWords, type QuizQuestion } from '../../../api/vocab';
import { usePlayer } from '../../../audio/player';
import { useAllWords } from '../useAllWords';
import { useQuizSession } from '../useQuizSession';
import { useWordsBySurah } from '../useWordsBySurah';
import { waitFor } from '../../../test-utils/waitFor';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useChapters: jest.fn(), useVerses: jest.fn() }));
jest.mock('../../../api/reading', () => ({ ...jest.requireActual('../../../api/reading'), useReadingStats: jest.fn() }));
jest.mock('../../../api/vocab', () => ({
  ...jest.requireActual('../../../api/vocab'),
  useQuizQuestions: jest.fn(),
  useAnswerWord: jest.fn(),
  useVocabWords: jest.fn(),
}));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const pause = jest.fn();
const playWord = jest.fn();
const q = (lemma: string, answer: number, location = '2:1:1'): QuizQuestion => ({
  lemma,
  location,
  pos: 'N',
  gloss: ['book', 'light'][answer]!,
  prompt: lemma,
  options: ['book', 'light', 'mercy', 'guidance'],
  answer,
  state: 'new',
});
const two = [q('كِتَاب', 0), q('نُور', 1, '2:2:1')];
const result = <T,>(over: Partial<{ data: T; error: Error | null; refetch: jest.Mock }> = {}) => ({ data: undefined, error: null, refetch: jest.fn(), ...over });
const params = { mode: 'meaning' as const, count: 2 };

beforeEach(() => {
  jest.clearAllMocks();
  (usePlayer.getState as jest.Mock).mockReturnValue({ pause, playWord });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useVerses as jest.Mock).mockReturnValue(result({ data: [] }));
  (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: two }));
  (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null }) });
});

const view = (h: { result: { current: ReturnType<typeof useQuizSession> } }) => h.result.current;
const question = (h: { result: { current: ReturnType<typeof useQuizSession> } }) => {
  const v = view(h);
  if (v.phase !== 'question') throw new Error(`phase is ${v.phase}`);
  return v;
};

describe('useQuizSession', () => {
  it('pauses the player on mount and starts on question 1', async () => {
    const h = await renderHook(() => useQuizSession(params));
    expect(pause).toHaveBeenCalled();
    expect(question(h)).toMatchObject({ index: 0, total: 2, picked: null, answered: false, arabicPrompt: true, audioUrl: undefined, saveFailed: false });
  });

  it('has the calm phases for no learner, loading, an error and an empty quiz', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    expect(view(await renderHook(() => useQuizSession(params))).phase).toBe('nolearner');
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    (useQuizQuestions as jest.Mock).mockReturnValue(result());
    expect(view(await renderHook(() => useQuizSession(params))).phase).toBe('loading');
    const refetch = jest.fn();
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ error: new Error('Offline'), refetch }));
    const e = view(await renderHook(() => useQuizSession(params)));
    expect(e).toMatchObject({ phase: 'error' });
    if (e.phase === 'error') e.retry();
    expect(refetch).toHaveBeenCalled();
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [] }));
    expect(view(await renderHook(() => useQuizSession(params))).phase).toBe('empty');
  });

  it('a pick sends the answer once; a second pick of the same question does nothing', async () => {
    const mutate = jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null });
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    const h = await renderHook(() => useQuizSession(params));
    await act(async () => question(h).pick(0));
    await act(async () => question(h).pick(1));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({ lemma: 'كِتَاب', correct: true });
    expect(question(h)).toMatchObject({ picked: 0, answered: true });
  });

  it('two picks in the same tick still send one answer', async () => {
    const mutate = jest.fn().mockResolvedValue({ lemma: 'x', state: 'learning', streak: 1, dueOn: null });
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    const h = await renderHook(() => useQuizSession(params));
    const { pick } = question(h);
    await act(async () => {
      pick(0);
      pick(1);
    });
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('next advances; the last next shows the summary with the score and mastered count', async () => {
    const mutate = jest.fn(() => Promise.resolve({ lemma: 'x', state: 'mastered', streak: 3, dueOn: null }));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    const h = await renderHook(() => useQuizSession(params));
    await act(async () => question(h).pick(0));
    await act(async () => question(h).next());
    expect(question(h).index).toBe(1);
    await act(async () => question(h).pick(0));
    await act(async () => question(h).next());
    expect(view(h)).toMatchObject({ phase: 'summary', correct: 1, total: 2, masteredCount: 2 });
  });

  it('a failed save sets saveFailed and retrySave sends the same answer again', async () => {
    const mutate = jest
      .fn()
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
      .mockImplementationOnce(() => Promise.resolve({ lemma: 'كِتَاب', state: 'learning', streak: 1, dueOn: null }));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    const h = await renderHook(() => useQuizSession(params));
    await act(async () => question(h).pick(0));
    expect(question(h).saveFailed).toBe(true);
    await act(async () => question(h).retrySave());
    expect(mutate).toHaveBeenLastCalledWith({ lemma: 'كِتَاب', correct: true });
    expect(question(h).saveFailed).toBe(false);
  });

  it('practiceAgain starts over with a fresh quiz', async () => {
    const refetch = jest.fn();
    (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)], refetch }));
    const h = await renderHook(() => useQuizSession({ ...params, count: 1 }));
    await act(async () => question(h).pick(0));
    await act(async () => question(h).next());
    const s = view(h);
    if (s.phase !== 'summary') throw new Error('no summary');
    await act(async () => s.practiceAgain());
    expect(refetch).toHaveBeenCalled();
    expect(view(h).phase).toBe('question');
  });

  it('an answer still saving when the next one is sent still counts when it lands', async () => {
    let land!: (v: unknown) => void;
    const slow = new Promise((r) => (land = r));
    const mastered = { lemma: 'x', state: 'mastered', streak: 3, dueOn: null };
    const mutate = jest.fn().mockImplementationOnce(() => slow).mockImplementationOnce(() => Promise.resolve(mastered));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    const h = await renderHook(() => useQuizSession(params));
    await act(async () => question(h).pick(0));
    await act(async () => question(h).next());
    await act(async () => question(h).pick(1));
    await act(async () => question(h).next());
    await act(async () => land(mastered));
    expect(view(h)).toMatchObject({ phase: 'summary', masteredCount: 2 });
  });

  it('a retry in flight is not sent twice', async () => {
    let land!: (v: unknown) => void;
    const mutate = jest
      .fn()
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
      .mockImplementationOnce(() => new Promise((r) => (land = r)));
    (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: mutate });
    const h = await renderHook(() => useQuizSession(params));
    await act(async () => question(h).pick(0));
    const retry = question(h).retrySave;
    await act(async () => {
      retry();
      retry();
    });
    expect(mutate).toHaveBeenCalledTimes(2);
    await act(async () => land({ lemma: 'x', state: 'learning', streak: 1, dueOn: null }));
  });

  it('practiceAgain shows loading until the new questions arrive, then starts on the first of them', async () => {
    let land!: () => void;
    let data = two;
    const refetch = jest.fn(() => new Promise<void>((r) => (land = () => ((data = [q('قَلَم', 0, '3:1:1')]), r()))));
    (useQuizQuestions as jest.Mock).mockImplementation(() => result({ data, refetch }));
    const h = await renderHook(() => useQuizSession(params));
    for (let i = 0; i < 2; i++) {
      await act(async () => question(h).pick(0));
      await act(async () => question(h).next());
    }
    const s = view(h);
    if (s.phase !== 'summary') throw new Error('no summary');
    await act(async () => s.practiceAgain());
    expect(view(h).phase).toBe('loading');
    await act(async () => land());
    expect(question(h)).toMatchObject({ index: 0, total: 1, picked: null });
    expect(question(h).question.lemma).toBe('قَلَم');
  });

  describe('audio mode', () => {
    const verse = { verseKey: '2:1', words: [{ location: '2:1:1', audioUrl: 'https://a.mp3' }] };

    it('plays the word once and replays on request; other modes have no audio', async () => {
      (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)] }));
      (useVerses as jest.Mock).mockReturnValue(result({ data: [verse] }));
      const h = await renderHook(() => useQuizSession({ mode: 'audio', count: 1 }));
      await waitFor(() => expect(playWord).toHaveBeenCalledWith('https://a.mp3'));
      expect(playWord).toHaveBeenCalledTimes(1);
      expect(question(h).audioUrl).toBe('https://a.mp3');
      await act(async () => question(h).playAudio());
      expect(playWord).toHaveBeenCalledTimes(2);
    });

    it('a word with no recording has a null audioUrl and plays nothing', async () => {
      (useQuizQuestions as jest.Mock).mockReturnValue(result({ data: [q('كِتَاب', 0)] }));
      (useVerses as jest.Mock).mockReturnValue(result({ data: [{ verseKey: '2:1', words: [{ location: '2:1:1', audioUrl: null }] }] }));
      const h = await renderHook(() => useQuizSession({ mode: 'audio', count: 1 }));
      expect(question(h).audioUrl).toBeNull();
      expect(playWord).not.toHaveBeenCalled();
    });
  });

  it('word mode draws an English prompt', async () => {
    const h = await renderHook(() => useQuizSession({ mode: 'word', count: 2 }));
    expect(question(h).arabicPrompt).toBe(false);
  });
});

const fatihah: Chapter = { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'ا', translatedName: 'T', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false };
const stats: ReadingStats = { ayatRead: 7, points: 1, seconds: 1, chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-10' }] };

describe('useWordsBySurah', () => {
  beforeEach(() => {
    (useChapters as jest.Mock).mockReturnValue(result({ data: [fatihah, { ...fatihah, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286 }] }));
    (useReadingStats as jest.Mock).mockReturnValue(result({ data: stats }));
  });

  it('cannot start until something is chosen; choosing a recent reading starts that range', async () => {
    const h = await renderHook(() => useWordsBySurah());
    expect(h.result.current.canStart).toBe(false);
    expect(h.result.current.recents).toHaveLength(1);
    expect(h.result.current.recents[0]).toMatchObject({ name: 'Al-Fatihah', selected: false });
    await act(async () => h.result.current.recents[0]!.choose());
    expect(h.result.current.canStart).toBe(true);
    expect(h.result.current.recents[0]!.selected).toBe(true);
    h.result.current.start();
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=meaning&chapter=1&from=1&to=7');
  });

  it('the custom range clamps from, to and the surah', async () => {
    const h = await renderHook(() => useWordsBySurah());
    await act(async () => h.result.current.custom.setChapter(2));
    expect(h.result.current.chosen).toEqual({ chapter: 2, from: 1, to: 1 });
    await act(async () => h.result.current.custom.setChapter(1));
    await act(async () => h.result.current.custom.setFrom(50));
    expect(h.result.current.custom).toMatchObject({ chapter: 1, from: 7, to: 7, versesCount: 7 });
    await act(async () => h.result.current.custom.setTo(3));
    expect(h.result.current.custom.to).toBe(7);
  });

  it('back leaves, or goes to the Practice tab when there is no history', async () => {
    const h = await renderHook(() => useWordsBySurah());
    h.result.current.back();
    expect(router.back).toHaveBeenCalled();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    h.result.current.back();
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });
});

describe('useAllWords', () => {
  const page = (next: string | null, total = 9, extra: object = {}) => ({
    data: { pages: [{ words: [{ lemma: 'a', gloss: 'book', pos: 'N', state: 'new', streak: 0, dueOn: null, example: '1:1:1' }], next, total }], pageParams: [null] },
    error: null,
    refetch: jest.fn(),
    hasNextPage: next !== null,
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
    ...extra,
  });

  it('lists the words with the total; the search takes effect after the debounce', async () => {
    (useVocabWords as jest.Mock).mockReturnValue(page(null));
    const h = await renderHook(() => useAllWords());
    expect(h.result.current).toMatchObject({ total: 9, filter: 'all' });
    expect(h.result.current.words).toHaveLength(1);
    await act(async () => h.result.current.setQuery('mercy'));
    expect(useVocabWords).toHaveBeenLastCalledWith('L1', {
      state: 'all',
      q: undefined,
      pos: 'all',
      sort: 'frequency',
    });
    await waitFor(() =>
      expect(useVocabWords).toHaveBeenLastCalledWith('L1', {
        state: 'all',
        q: 'mercy',
        pos: 'all',
        sort: 'frequency',
      }),
    );
  });

  it('the filter changes the state requested', async () => {
    (useVocabWords as jest.Mock).mockReturnValue(page(null));
    const h = await renderHook(() => useAllWords());
    await act(async () => h.result.current.setFilter('mastered'));
    expect(useVocabWords).toHaveBeenLastCalledWith('L1', {
      state: 'mastered',
      q: undefined,
      pos: 'all',
      sort: 'frequency',
    });
  });

  it('loadMore fetches the next page, but not without one and not while one is loading', async () => {
    const more = page('a');
    (useVocabWords as jest.Mock).mockReturnValue(more);
    const h = await renderHook(() => useAllWords());
    await act(async () => h.result.current.loadMore());
    expect(more.fetchNextPage).toHaveBeenCalledTimes(1);
    const last = page(null);
    (useVocabWords as jest.Mock).mockReturnValue(last);
    const h2 = await renderHook(() => useAllWords());
    await act(async () => h2.result.current.loadMore());
    expect(last.fetchNextPage).not.toHaveBeenCalled();
    const busy = page('a', 9, { isFetchingNextPage: true });
    (useVocabWords as jest.Mock).mockReturnValue(busy);
    const h3 = await renderHook(() => useAllWords());
    await act(async () => h3.result.current.loadMore());
    expect(busy.fetchNextPage).not.toHaveBeenCalled();
  });

  it('exposes an error and its retry', async () => {
    const refetch = jest.fn();
    (useVocabWords as jest.Mock).mockReturnValue({ ...page(null), data: undefined, error: new Error('Offline'), refetch });
    const h = await renderHook(() => useAllWords());
    expect(h.result.current.error?.message).toBe('Offline');
    h.result.current.retry();
    expect(refetch).toHaveBeenCalled();
  });
});
