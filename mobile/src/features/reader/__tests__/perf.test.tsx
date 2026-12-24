/**
 * Render budgets for the Reader. Every word cell draws its Arabic through `wordText` once per
 * render, so counting those calls counts word-cell renders: the work the phone does per tick.
 */
import type { ReactElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useMarkDone, useRecitation, useReciters, useVerses, useDailyPortion } from '../../../api/queries';
import type { Chapter, Verse, Word } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { useTips } from '../../../state/tips';
import { useThemeSettings } from '../../../theme/settings';
import { useReaderSettings } from '../readerSettings';
import { ReaderScreen } from '../ReaderScreen';
import { wordText } from '../script';
import { VerseTile } from '../VerseTile';

jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
jest.mock('../script', () => {
  const actual = jest.requireActual('../script');
  return { ...actual, wordText: jest.fn(actual.wordText) };
});
jest.mock('../../../ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
  useFocusEffect: (callback: () => void | (() => void)) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/reading', () => ({
  useLogReadingTime: () => ({ mutate: jest.fn() }),
  useReadingStats: () => ({ data: undefined }),
}));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(() => ({ data: [] })),
  useMarkDone: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(),
  useVersesByPage: jest.fn(() => ({ data: undefined })),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: () => ({ data: { lemmas: [] } }),
}));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: () => ({ data: [] }),
  useWordRoot: () => ({ data: undefined }),
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const cellRenders = () => (wordText as jest.Mock).mock.calls.length;

const word = (key: string, position: number): Word => ({
  position,
  charType: 'word',
  textUthmani: `w${key}:${position}`,
  textImlaei: `w${key}:${position}`,
  textIndopak: `w${key}:${position}`,
  translation: { text: `g${position}`, languageName: 'english' },
  transliteration: { text: `t${position}`, languageName: 'english' },
  audioUrl: `https://audio/${key}:${position}.mp3`,
  pageNumber: 1,
  lineNumber: 1,
  location: `${key}:${position}`,
});

/** Al-Baqarah 282 has 128 words; a long ayah is where a tick costs most. */
const LONG = 128;
const verse = (n: number, count: number): Verse => {
  const key = `2:${n}`;
  return {
    id: n,
    verseKey: key,
    verseNumber: n,
    textUthmani: '',
    pageNumber: 1,
    juzNumber: 1,
    words: Array.from({ length: count }, (_, i) => word(key, i + 1)),
    translations: [{ resourceId: 20, text: `Translation ${n}`, resourceName: 'Sahih' }],
  };
};
const verses = [verse(1, LONG), verse(2, 30), verse(3, 30)];

const baqarah: Chapter = {
  id: 2,
  nameSimple: 'Al-Baqarah',
  nameArabic: 'البقرة',
  translatedName: 'The Cow',
  versesCount: 286,
  revelationPlace: 'madinah',
  firstPage: 2,
  bismillahPre: true,
};

const actions = {
  playWord: jest.fn(async () => undefined),
  playChapter: jest.fn(async () => undefined),
  toggle: jest.fn(),
  stop: jest.fn(),
  pause: jest.fn(),
};
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;
const tick = (state: object) => act(async () => usePlayer.setState(state));
const noop = () => undefined;

beforeEach(() => {
  jest.clearAllMocks();
  // The first-use guide is modal; these tests are about the reader under it.
  useTips.setState({ seen: ['reader'] });
  useThemeSettings.setState({ family: 'noor', appearance: 'light', reduceGlass: false });
  useReaderSettings.setState({ fontScale: 1, showTranslation: true, reciterId: 7, reciterKind: 'ayah', translationId: 20 });
  usePlayer.setState({ chapter: 2, verseKey: '2:1', word: 1, playing: true, loading: false, cursor: null, ...actions });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
  (useMarkDone as jest.Mock).mockReturnValue({ mutate: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: [] });
  (useReciters as jest.Mock).mockReturnValue({ data: [], isLoading: false, error: null, refetch: jest.fn() });
});

describe('a playback tick in a long ayah', () => {
  it('re-renders only the word that stops and the word that starts', async () => {
    await render(<VerseTile verse={verses[0]} dailyPortion="none" fadeMs={600} onMarkDone={noop} />);
    expect(cellRenders()).toBe(LONG);
    (wordText as jest.Mock).mockClear();
    await tick({ word: 2 });
    expect(cellRenders()).toBe(2);
    (wordText as jest.Mock).mockClear();
    await tick({ word: 3 });
    expect(cellRenders()).toBe(2);
  });

  it('in the whole reader, a word tick re-renders two word cells', async () => {
    await render(wrap(<ReaderScreen chapter={2} />));
    (wordText as jest.Mock).mockClear();
    await tick({ word: 2 });
    expect(cellRenders()).toBe(2);
  });

  it('the next ayah starting re-renders no word cell of either ayah but the one that was lit', async () => {
    useReaderSettings.setState({ highlightStyle: 'box' });
    await render(wrap(<ReaderScreen chapter={2} />));
    (wordText as jest.Mock).mockClear();
    await tick({ verseKey: '2:2', word: null });
    expect(cellRenders()).toBe(1);
  });

  it('with Glow, the next ayah starting also readies the ayah after it, once, and nothing more', async () => {
    useReaderSettings.setState({ highlightStyle: 'glow' });
    await render(wrap(<ReaderScreen chapter={2} />));
    (wordText as jest.Mock).mockClear();
    await tick({ verseKey: '2:2', word: null });
    // The lit word, plus the words of 2:3 coming into the fade window.
    expect(cellRenders()).toBeLessThanOrEqual(1 + verses[2].words.length);
    (wordText as jest.Mock).mockClear();
    await tick({ word: 2 });
    expect(cellRenders()).toBeLessThanOrEqual(2);
  });

  it('pause and play re-render no word cell', async () => {
    await render(wrap(<ReaderScreen chapter={2} />));
    (wordText as jest.Mock).mockClear();
    await tick({ playing: false });
    await tick({ playing: true });
    expect(cellRenders()).toBe(0);
  });
});

describe('a word tap', () => {
  it('plays and opens the word without re-rendering the ayah, then opens the sheet', async () => {
    usePlayer.setState({ chapter: null, verseKey: null, word: null, playing: false });
    await render(wrap(<ReaderScreen chapter={2} />));
    (wordText as jest.Mock).mockClear();
    await fireEvent.press(screen.getByText('w2:2:5'));
    expect(actions.playWord).toHaveBeenCalledWith('https://audio/2:2:5.mp3');
    expect(screen.getByTestId('word-focus-2:2')).toBeTruthy();
    // Only the tapped cell (now marked as opened) and its panel draw Arabic; the rest stay as they were.
    expect(cellRenders()).toBe(2);
    await fireEvent.press(screen.getByTestId('word-2:2:5'));
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=2:2:5');
  });
});
