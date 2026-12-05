import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HifzTestScreen from '../../app/hifz-test';
import { useHifz, useHifzDue, useReview, useSetAyahStatus, type AyahProgress, type AyahStatus } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useMe, useVerses } from '../../src/api/queries';
import type { Chapter, Verse } from '../../src/api/types';
import { copy } from '../../src/copy';
import { reciteSupport } from '../../src/features/recite/reciteSupport';
import { useInterfaceLanguage } from '../../src/i18n/store';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useMe: jest.fn(),
  useVerses: jest.fn(),
  useHifzSummary: jest.fn(() => ({ data: undefined })),
}));
jest.mock('../../src/api/hifz', () => ({
  ...jest.requireActual('../../src/api/hifz'),
  useHifz: jest.fn(),
  useHifzDue: jest.fn(),
  useReview: jest.fn(),
  useSetAyahStatus: jest.fn(),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../src/features/reader/speechRecognitionRuntime', () => ({ loadSpeechRecognitionRuntime: jest.fn() }));
jest.mock('../../src/features/recite/reciteSupport', () => ({ reciteSupport: jest.fn(), RECITE_LOCALE: 'ar-SA' }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const query = <T,>(over: Partial<{ data: T; error: Error | null; isError: boolean; isLoading: boolean; refetch: jest.Mock }> = {}) => ({
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});

const WORDS = ['كَلِمَةٌ١', 'كَلِمَةٌ٢'];
/** A surah of `n` ayat, each of two words; the texts carry their ayah number so none repeats. */
const verses = (chapter: number, n: number): Verse[] =>
  Array.from({ length: n }, (_, i) => {
    const num = i + 1;
    return {
      id: chapter * 1000 + num,
      verseKey: `${chapter}:${num}`,
      verseNumber: num,
      textUthmani: `${WORDS.map((w) => `${w}-${num}`).join(' ')}`,
      pageNumber: 1,
      juzNumber: 29,
      translations: [],
      words: WORDS.map((w, p) => ({
        position: p + 1,
        charType: 'word',
        textUthmani: `${w}-${num}`,
        textImlaei: '',
        textIndopak: '',
        audioUrl: null,
      })),
    } as unknown as Verse;
  });
const chapter = (id: number, nameSimple: string, versesCount: number): Chapter => ({
  id,
  nameSimple,
  nameArabic: '',
  translatedName: '',
  versesCount,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: true,
});
const progress = (verseKey: string, status: AyahStatus, nextReviewOn: string | null = null): AyahProgress => ({
  verseKey,
  chapter: Number(verseKey.split(':')[0]),
  juz: 29,
  status,
  nextReviewOn,
});

let mark: jest.Mock;
let review: jest.Mock;
let hifzList: AyahProgress[];

const open = async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <HifzTestScreen />
    </SafeAreaProvider>,
  );
};
const press = async (name: string) => {
  // Begin is a hold-to-begin button; with a screen reader on (mocked below) a tap begins.
  if (name === copy.hifzTestBegin) {
    await waitFor(() => expect(screen.getByTestId('test-begin')).toBeTruthy());
    await act(async () => {
      await Promise.resolve();
    });
    return fireEvent.press(screen.getByTestId('test-begin'));
  }
  return fireEvent.press(screen.getByRole('button', { name }));
};
/** Every piece of text on screen (not style or drawing props), for checks on what the learner reads. */
const shownText = (): string => {
  const walk = (n: unknown): string[] =>
    typeof n === 'string'
      ? [n]
      : Array.isArray(n)
        ? n.flatMap(walk)
        : n && typeof n === 'object' && 'children' in n
          ? walk((n as { children: unknown }).children)
          : [];
  return walk(screen.toJSON()).join(' ');
};
const wordAt = (ayah: number, w: number) => `${WORDS[w]}-${ayah}`;

/** Taps "Show next" through every word of the passage, then Done on the session. */
const runTap = async (total: number) => {
  for (let i = 0; i < total; i++) await press(copy.hifzTestShowNext);
  await press(copy.done);
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  mark = jest.fn();
  review = jest.fn().mockResolvedValue(undefined);
  hifzList = [progress('67:1', 'learning'), progress('67:2', 'learning'), progress('67:3', 'new')];
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
  (router.canGoBack as jest.Mock).mockReturnValue(true);
  (useMe as jest.Mock).mockReturnValue(query({ data: { learners: [{ id: 'l1' }] } }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(
    query({ data: [chapter(1, 'Al-Fatihah', 7), chapter(67, 'Al-Mulk', 30), chapter(78, 'An-Naba', 40)] }),
  );
  (useHifz as jest.Mock).mockImplementation(() => query({ data: hifzList }));
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
  (useVerses as jest.Mock).mockImplementation((id: number) => query({ data: id > 0 ? verses(id, id === 1 ? 7 : 30) : undefined }));
  (useReview as jest.Mock).mockReturnValue({ mutateAsync: review });
  (useSetAyahStatus as jest.Mock).mockReturnValue({ mutate: mark });
  (reciteSupport as jest.Mock).mockResolvedValue('ready');
  useInterfaceLanguage.setState({ account: null });
});

describe('Hifz test route: setup', () => {
  it("opens on the learner's passage when no range is given", async () => {
    await open();
    // First Learning ayah is 67:1, and the Learning ayat after it run on: 67:1-2.
    expect(screen.getByText(copy.hifzTestRange('Al-Mulk', 1, 2))).toBeTruthy();
    // The setup previews the passage's words, veiled.
    expect(useVerses).toHaveBeenCalledWith(67);
    await press(copy.hifzTestBegin);
    expect(screen.queryByTestId('test-begin')).toBeNull();
  });

  it('waits for the learner’s memorizing before choosing a passage', async () => {
    (useHifz as jest.Mock).mockReturnValue(query({ data: undefined, isLoading: true }));
    await open();
    expect(screen.queryByTestId('test-begin')).toBeNull();
    expect(screen.getByLabelText(copy.grammarLoading)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.readerClose })).toBeTruthy();
  });

  it('offers a retry when the learner’s memorizing cannot load', async () => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    (useHifz as jest.Mock).mockReturnValue(query({ data: undefined, isError: true, refetch }));
    await open();
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    await press(copy.retry);
    expect(refetch).toHaveBeenCalled();
  });

  it('query params choose the range', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '78', from: '3', to: '6' });
    await open();
    expect(screen.getByText(copy.hifzTestRange('An-Naba', 3, 6))).toBeTruthy();
    await press(copy.hifzTestBegin);
    expect(useVerses).toHaveBeenCalledWith(78);
  });

  it('ignores parameters that are not a surah and falls back to the learner’s passage', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: 'abc', from: '3' });
    await open();
    expect(screen.getByText(copy.hifzTestRange('Al-Mulk', 1, 2))).toBeTruthy();
  });

  it('keeps a range within ten ayat and inside the surah', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '1', from: '2', to: '99' });
    await open();
    // Al-Fatihah has seven ayat: 2-7, not past the end.
    expect(screen.getByText(copy.hifzTestRange('Al-Fatihah', 2, 7))).toBeTruthy();
  });

  it('the recite option is absent when recitation is not ready', async () => {
    (reciteSupport as jest.Mock).mockResolvedValue('needs-download');
    await open();
    // The support check is asynchronous: let it settle before asserting absence.
    await waitFor(() => expect(reciteSupport).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(copy.hifzTestRevealTap)).toBeTruthy();
    expect(screen.getByText(copy.hifzTestRevealTimer)).toBeTruthy();
    expect(screen.queryByText(copy.hifzTestRevealRecite)).toBeNull();
  });

  it('shows the recite option once the phone is ready', async () => {
    await open();
    expect(await screen.findByText(copy.hifzTestRevealRecite)).toBeTruthy();
  });

  it('offers four ways to be tested, word by word by default', async () => {
    await open();
    const mode = (name: string) => screen.getByRole('radio', { name });
    expect(mode(copy.hifzTestModeWords).props.accessibilityState.checked).toBe(true);
    expect(mode(copy.hifzTestModeAyat).props.accessibilityState.checked).toBe(false);
    expect(mode(copy.hifzTestModeNext)).toBeTruthy();
    expect(mode(copy.hifzTestModeBlank)).toBeTruthy();
    // The reveal choices belong to the hide tests.
    expect(screen.getByText(copy.hifzTestRevealTap)).toBeTruthy();
  });

  it('labels the mode and reveal pickers for a screen reader', async () => {
    await open();
    expect(screen.getByLabelText(copy.hifzTestVeilLabel)).toBeTruthy();
    expect(screen.getByLabelText(copy.hifzTestVeilLifts)).toBeTruthy();
  });

  it('choosing a quiz hides the reveal choices', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: copy.hifzTestModeNext }));
    expect(screen.queryByText(copy.hifzTestRevealTap)).toBeNull();
  });

  it('a surah change cannot leave a stale range under the setup', async () => {
    const { rerender } = await render(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <HifzTestScreen />
      </SafeAreaProvider>,
    );
    expect(screen.getByText(copy.hifzTestRange('Al-Mulk', 1, 2))).toBeTruthy();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '78', from: '3', to: '6' });
    await rerender(
      <SafeAreaProvider initialMetrics={{ frame, insets }}>
        <HifzTestScreen />
      </SafeAreaProvider>,
    );
    expect(screen.getByText(copy.hifzTestRange('An-Naba', 3, 6))).toBeTruthy();
  });

  it('closes from the header, falling to the Memorize tab when nothing is behind', async () => {
    await open();
    await press(copy.readerClose);
    expect(router.back).toHaveBeenCalledTimes(1);
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await press(copy.readerClose);
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });
});

describe('Hifz test route: running and summary', () => {
  it('Begin runs the session and Done shows the summary', async () => {
    await open();
    await press(copy.hifzTestBegin);
    expect(screen.queryByRole('button', { name: copy.hifzTestBegin })).toBeNull();
    expect(screen.queryByText(wordAt(1, 0))).toBeNull();
    await press(copy.hifzTestShowNext);
    expect(screen.getByText(wordAt(1, 0))).toBeTruthy();
    for (let i = 0; i < 3; i++) await press(copy.hifzTestShowNext);
    await press(copy.done);
    // The session's own Done hands over to the summary, which has a Done of its own.
    expect(screen.getByText(copy.hifzTestAllClear)).toBeTruthy();
    await press(copy.done);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('keeps a way out while the test runs, and when reciting is blocked', async () => {
    await open();
    await press(copy.hifzTestBegin);
    await press(copy.readerClose);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('summary lists only ayat with misses or hints', async () => {
    await open();
    await press(copy.hifzTestBegin);
    // Ayah 1: say both words. Ayah 2: don't know the first, then the second shows.
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestDontKnow);
    await press(copy.hifzTestShowNext);
    await press(copy.done);
    expect(screen.getByText(copy.hifzTestLookAgain)).toBeTruthy();
    expect(screen.getByText(copy.ayahRef('Al-Mulk', 2))).toBeTruthy();
    expect(screen.queryByText(copy.ayahRef('Al-Mulk', 1))).toBeNull();
    expect(screen.queryByText(copy.hifzTestAllClear)).toBeNull();
  });

  it('counts words shown with help in the wording Recite uses', async () => {
    await open();
    await press(copy.hifzTestBegin);
    await press(copy.hifzTestHint);
    await press(copy.hifzTestShowNext);
    for (let i = 0; i < 3; i++) await press(copy.hifzTestShowNext);
    await press(copy.done);
    expect(screen.getByText(copy.reciteHelped(1))).toBeTruthy();
    expect(screen.getByText(copy.ayahRef('Al-Mulk', 1))).toBeTruthy();
  });

  it('summary never shows a percentage or a score', async () => {
    await open();
    await press(copy.hifzTestBegin);
    await press(copy.hifzTestDontKnow);
    await press(copy.hifzTestHint);
    await press(copy.hifzTestShowNext);
    for (let i = 0; i < 2; i++) await press(copy.hifzTestShowNext);
    await press(copy.done);
    expect(screen.getByText(copy.hifzTestLookAgain)).toBeTruthy();
    const all = shownText();
    expect(all).not.toMatch(/%|\d+\s*\/\s*\d+/);
  });

  it('Mark as memorized posts the Learning ayat that went well', async () => {
    await open();
    await press(copy.hifzTestBegin);
    // Ayah 1 clean, ayah 2 missed: only 67:1 is offered.
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestDontKnow);
    await press(copy.hifzTestShowNext);
    await press(copy.done);
    await press(copy.hifzTestMarkMemorized);
    expect(mark).toHaveBeenCalledTimes(1);
    expect(mark).toHaveBeenCalledWith({ status: 'memorized', items: [{ verseKey: '67:1', juz: 29 }] }, expect.any(Object));
  });

  it('Mark as memorized says it could not save, and brings the button back to try again', async () => {
    mark.mockImplementationOnce((_vars, opts: { onError?: (e: Error) => void }) => opts.onError?.(new Error('offline')));
    await open();
    await press(copy.hifzTestBegin);
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestDontKnow);
    await press(copy.hifzTestShowNext);
    await press(copy.done);
    await press(copy.hifzTestMarkMemorized);
    expect(await screen.findByText(copy.hifzTestSaveFailed)).toBeTruthy();
    // The button is back; pressing it again tries again and clears the line.
    await press(copy.hifzTestMarkMemorized);
    expect(mark).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(copy.hifzTestSaveFailed)).toBeNull();
    expect(screen.queryByRole('button', { name: copy.hifzTestMarkMemorized })).toBeNull();
  });

  it('offers no Mark as memorized for an ayah that is not Learning', async () => {
    hifzList = [progress('67:1', 'memorized', '2099-01-01'), progress('67:2', 'memorized', '2099-01-01')];
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '1', to: '2' });
    await open();
    await press(copy.hifzTestBegin);
    await runTap(4);
    expect(screen.getByText(copy.hifzTestAllClear)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.hifzTestMarkMemorized })).toBeNull();
  });

  it('sends the results to Review and says it is saving, without claiming a sync', async () => {
    hifzList = [progress('67:1', 'memorized', '2000-01-01'), progress('67:2', 'memorized', '2000-01-01')];
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '1', to: '2' });
    let release: () => void = () => undefined;
    review.mockImplementation(() => new Promise<void>((r) => (release = r)));
    await open();
    await press(copy.hifzTestBegin);
    await runTap(4);
    expect(review).toHaveBeenCalledWith({ verseKey: '67:1', good: true, requestId: expect.any(String) });
    expect(screen.getByText(copy.hifzTestSaving)).toBeTruthy();
    // Both ayat are sent, one after the other.
    await act(async () => release());
    expect(screen.getByText(copy.hifzTestSaving)).toBeTruthy();
    await act(async () => release());
    expect(review.mock.calls.map(([a]) => a.verseKey)).toEqual(['67:1', '67:2']);
    expect(screen.queryByText(copy.hifzTestSaving)).toBeNull();
    expect(screen.queryByText(/sync/i)).toBeNull();
  });

  it('says it could not save, and retries', async () => {
    hifzList = [progress('67:1', 'memorized', '2000-01-01'), progress('67:2', 'memorized', '2000-01-01')];
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '1', to: '2' });
    review.mockRejectedValueOnce(new Error('offline'));
    await open();
    await press(copy.hifzTestBegin);
    await runTap(4);
    expect(await screen.findByText(copy.hifzTestSaveFailed)).toBeTruthy();
    await press(copy.retry);
    expect(review.mock.calls.map(([a]) => a.verseKey)).toEqual(['67:1', '67:1', '67:2']);
    // The retry is the same review, not a second one.
    expect(review.mock.calls[1][0].requestId).toBe(review.mock.calls[0][0].requestId);
  });

  it('keeps sending after the screen is left', async () => {
    hifzList = [progress('67:1', 'memorized', '2000-01-01'), progress('67:2', 'memorized', '2000-01-01')];
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '1', to: '2' });
    const releases: (() => void)[] = [];
    review.mockImplementation(() => new Promise<void>((r) => releases.push(r)));
    await open();
    await press(copy.hifzTestBegin);
    await runTap(4);
    await press(copy.done);
    expect(router.back).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await act(async () => releases[0]());
    expect(review.mock.calls.map(([a]) => a.verseKey)).toEqual(['67:1', '67:2']);
  });

  it('runs from the chosen speed and unit', async () => {
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: copy.hifzTestModeAyat }));
    await press(copy.hifzTestBegin);
    // One ayah at a time: the first Show next reveals the whole first ayah.
    await press(copy.hifzTestShowNext);
    expect(screen.getByText(wordAt(1, 0))).toBeTruthy();
    expect(screen.getByText(wordAt(1, 1))).toBeTruthy();
    expect(screen.queryByText(wordAt(2, 0))).toBeNull();
  });
});

describe('Hifz test route: in Hausa', () => {
  it('has no English new-string text on setup or the summary', async () => {
    useInterfaceLanguage.setState({ account: 'ha' });
    try {
      await open();
      expect(screen.getByRole('header', { name: copy.hifzTestTitle })).toBeTruthy();
      expect(screen.getByRole('button', { name: copy.hifzTestBegin })).toBeTruthy();
      expect(screen.queryByText(/Test yourself|One word at a time|One ayah at a time|Tap to show|Show by itself|Begin|From ayah/)).toBeNull();
      await press(copy.hifzTestBegin);
      await press(copy.hifzTestDontKnow);
      for (let i = 0; i < 3; i++) await press(copy.hifzTestShowNext);
      await press(copy.done);
      expect(screen.getByText(copy.hifzTestLookAgain)).toBeTruthy();
      expect(screen.queryByText(/Ayat to look at again|shown with help|Mark as memorized|Saving to your Review|Couldn't save|Done/)).toBeNull();
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });
});

describe('Hifz test route: quizzes', () => {
  const finish = async (kind: 'nextAyah' | 'fillBlank') => {
    await fireEvent.press(screen.getByRole('radio', { name: kind === 'nextAyah' ? copy.hifzTestModeNext : copy.hifzTestModeBlank }));
    await press(copy.hifzTestBegin);
  };
  /** The answer options are the only buttons that carry an open (not disabled) state. */
  const openOptions = () => screen.queryAllByRole('button').filter((b) => b.props.accessibilityState?.disabled === false);
  /** Picks the first option of every question and moves on, until the summary shows. */
  const answerAll = async () => {
    for (let guard = 0; guard < 10 && !screen.queryByText(copy.hifzTestAllClear) && !screen.queryByText(copy.hifzTestLookAgain); guard++) {
      await fireEvent.press(openOptions()[0]);
      await press(screen.queryByRole('button', { name: copy.quizNext }) ? copy.quizNext : copy.done);
    }
  };

  it('a next-ayah quiz runs, then shows the same summary', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '1', to: '3' });
    await open();
    await finish('nextAyah');
    expect(screen.getByText(copy.hifzQuizNextAyah)).toBeTruthy();
    expect(screen.getByText(copy.hifzQuizProgress(1, 2))).toBeTruthy();
    // A quiz is not the reveal run.
    expect(screen.queryByText(copy.hifzTestShowNext)).toBeNull();
    await answerAll();
    expect(screen.queryByText(copy.hifzQuizProgress(1, 2))).toBeNull();
    expect(screen.getByRole('button', { name: copy.done })).toBeTruthy();
    expect(screen.queryByText(copy.hifzTestAllClear) ?? screen.queryByText(copy.hifzTestLookAgain)).toBeTruthy();
    expect(shownText()).not.toMatch(/%|\d+\s*\/\s*\d+/);
  });

  it('a fill-the-blank quiz draws the ayah with one word hidden', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '2', to: '3' });
    await open();
    await finish('fillBlank');
    expect(screen.getByText(copy.hifzQuizFillBlank)).toBeTruthy();
    expect(screen.getByText(copy.hifzQuizProgress(1, 2))).toBeTruthy();
    expect(screen.getAllByLabelText(/./).length).toBeGreaterThan(0);
    const hidden = screen.queryAllByLabelText(new RegExp(`^${copy.hifzTestHiddenWord(1).replace(/\d+$/, '')}\\d+$`));
    expect(hidden).toHaveLength(1);
  });

  it('a result reaches the Review schedule once per ayah, only for what is due', async () => {
    hifzList = [progress('67:1', 'memorized', '2000-01-01'), progress('67:2', 'memorized', '2000-01-01'), progress('67:3', 'memorized', '2099-01-01')];
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '1', to: '3' });
    await open();
    await finish('nextAyah');
    await answerAll();
    await act(async () => {
      await Promise.resolve();
    });
    const sent = review.mock.calls.map(([a]) => a.verseKey);
    // The answers are ayat 2 and 3 (prompts 1 and 2); 67:2 is memorized and due, so something was posted.
    expect(sent.length).toBeGreaterThan(0);
    expect(sent).toContain('67:2');
    expect(new Set(sent).size).toBe(sent.length);
    // The quiz stays inside the chosen passage, and 67:1 (only ever a prompt) is never graded.
    sent.forEach((k) => expect(['67:2', '67:3']).toContain(k));
    // 67:3 is not due, so a clean answer must never go as good.
    expect(review.mock.calls.filter(([a]) => a.verseKey === '67:3' && a.good === true)).toHaveLength(0);
  });

  it('a one-ayah passage mid-surah has no next-ayah question: the short message, nothing graded', async () => {
    hifzList = [progress('67:2', 'memorized', '2000-01-01')];
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '67', from: '2', to: '2' });
    await open();
    await finish('nextAyah');
    expect(screen.getByText(copy.hifzQuizTooShort)).toBeTruthy();
    expect(review).not.toHaveBeenCalled();
  });

  it('the last ayah of a surah has no next ayah: a short message and a way back, not an empty quiz', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '1', from: '7', to: '7' });
    await open();
    await finish('nextAyah');
    expect(screen.getByText(copy.hifzQuizTooShort)).toBeTruthy();
    expect(screen.queryByText(copy.hifzQuizProgress(1, 0))).toBeNull();
    await press(copy.hifzQuizBack);
    expect(screen.getByRole('button', { name: copy.hifzTestBegin })).toBeTruthy();
    expect(screen.getByText(copy.hifzTestRange('Al-Fatihah', 7, 7))).toBeTruthy();
    // And the header still closes.
    await press(copy.readerClose);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('after going back, another quiz kind starts a new session', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ chapter: '1', from: '7', to: '7' });
    await open();
    await finish('nextAyah');
    await press(copy.hifzQuizBack);
    await finish('fillBlank');
    expect(screen.getByText(copy.hifzQuizFillBlank)).toBeTruthy();
    expect(screen.getByText(copy.hifzQuizProgress(1, 1))).toBeTruthy();
  });
});
