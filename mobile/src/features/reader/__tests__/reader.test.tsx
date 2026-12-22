import { Profiler, type ReactElement } from 'react';
import { AccessibilityInfo, Animated, AppState, StyleSheet, type AppStateStatus } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  useActiveLearnerId,
  useChapters,
  useMarkDone,
  useRecitation,
  useReciters,
  useVerses,
  useChapterStart,
  useVersesByPage,
  useDailyPortion,
} from '../../../api/queries';
import { copy } from '../../../copy';
import type { AyahAudio, Chapter, Verse, Word, DailyPortionState } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { haptics } from '../../../haptics';
import { FOLLOW_PAUSE_MS } from '../followPause';
import { useReaderPosition } from '../../../state/readerPosition';
import { palette } from '../../../theme/palettes';
import { useThemeSettings } from '../../../theme/settings';
import { FlashList } from '@shopify/flash-list';
import { localDate } from '../../../api/dates';
import { useDailySession } from '../../../state/dailySession';
import { useTips } from '../../../state/tips';
import { QUIET_MS, useHints } from '../../hints';
import { AyahActions } from '../AyahActions';
import { verseHighlight } from '../highlight';
import { ReaderScreen } from '../ReaderScreen';
import { groupMushafLines, MushafLine } from '../MushafLines';
import { OfflineMushafSheet } from '../OfflineMushafSheet';
import { ReaderSettingsSheet } from '../ReaderSettingsSheet';
import { ReciterSheet } from '../ReciterSheet';
import { useReaderSettings } from '../readerSettings';
import { useRootThread } from '../rootThread';
import { VerseTile } from '../VerseTile';
import { useKeepAwake } from 'expo-keep-awake';
import { withAlpha } from '../../../theme/contrast';
import { WordSheet } from '../WordSheet';
import { surahNameGlyph } from '../surahNameGlyph';

let mockSwift = true;
let mockMuteFreeroam = false;
jest.mock('../FreeroamReader', () => {
  const actual = jest.requireActual<typeof import('../FreeroamReader')>('../FreeroamReader');
  return { ...actual, FreeroamReader: (props: object) => (mockMuteFreeroam ? null : actual.FreeroamReader(props as never)) };
});
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
jest.mock('../../../ui/swift/available', () => ({ swiftUIScreens: () => mockSwift }));
// The reader keeps the shared design on iPhone; these tests still cover its dormant SwiftUI chrome.
jest.mock('../../../ui/swift/readerLook', () => ({ readerSwiftUI: () => mockSwift }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
  useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('../../../haptics', () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() },
}));
// The reading timer has its own tests (readingtimer.test.tsx); here it stays quiet.
jest.mock('../../../api/reading', () => ({
  useLogReadingTime: () => ({ mutate: jest.fn() }),
  useReadingStats: () => ({ data: undefined }),
}));
// Placeholder words standing for what Quran Foundation returns for 1:1, never typed Quran.
const mockBasmala = {
  verseKey: '1:1',
  textUthmani: 'spoken-1:1',
  words: [1, 2, 3, 4, 5].map((n) => ({ position: n, charType: n === 5 ? 'end' : 'word', textUthmani: n === 5 ? 'end' : `b${n}`, textIndopak: `p${n}`, textImlaei: `i${n}` })),
};
jest.mock('../../../api/queries', () => ({
  useVerseRange: (_c: number, _from: number, to: number) => ({ data: to ? [mockBasmala] : undefined }),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(() => ({ data: [] })),
  useMarkDone: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useChapterStart: jest.fn(),
  useVerses: jest.fn(),
  useVerseByKey: jest.fn(() => ({ data: undefined })),
  useVersesByPage: jest.fn(),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: () => ({ data: { lemmas: [] } }),
  useVocabWord: () => ({ data: undefined }),
  useStartWord: () => ({ mutate: jest.fn(), isPending: false, isSuccess: false }),
}));
// The word sheet's Root section has its own tests (wordroot.test.tsx); here it just stays quiet.
jest.mock('../../../api/roots', () => ({
  useAyahRoots: () => ({ data: [] }),
  useWordRoot: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  useWordGrammar: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  useLemma: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  isRootsUnavailable: () => false,
}));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@shopify/flash-list', () => {
  const actual = jest.requireActual('@shopify/flash-list');
  // FlashList is an exotic component (not a function), so wrap it to get a spy.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react');
  return { ...actual, FlashList: jest.fn((props: object) => createElement(actual.FlashList, props)) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const t = palette('noor', false);
const hl = verseHighlight(t);

const word = (key: string, position: number, text: string, gloss: string, charType = 'word'): Word => ({
  position,
  charType,
  textUthmani: text,
  textImlaei: text,
  textIndopak: text,
  translation: { text: gloss, languageName: 'english' },
  transliteration: { text: `tr-${gloss}`, languageName: 'english' },
  audioUrl: charType === 'word' ? `https://audio/${key}:${position}.mp3` : null,
  pageNumber: 1,
  lineNumber: 1,
  location: `${key}:${position}`,
});

const verse = (n: number, words: [string, string][]): Verse => {
  const key = `1:${n}`;
  return {
    id: n,
    verseKey: key,
    verseNumber: n,
    textUthmani: words.map((w) => w[0]).join(' '),
    pageNumber: 1,
    juzNumber: 1,
    words: [
      ...words.map(([a, g], i) => word(key, i + 1, a, g)),
      word(key, words.length + 1, String(n), '', 'end'),
    ],
    translations: [{ resourceId: 20, text: `Translation ${n}<sup foot_note=1>1</sup>`, resourceName: 'Sahih' }],
  };
};

const verses = [
  verse(1, [['بِسْمِ', 'In (the) name'], ['ٱللَّهِ', '(of) Allah']]),
  verse(2, [['ٱلْحَمْدُ', 'All praises'], ['لِلَّهِ', '(be) to Allah']]),
  verse(3, [['ٱلرَّحْمَـٰنِ', 'The Most Gracious']]),
];

const baqarahVerses = Array.from({ length: 12 }, (_, index) => {
  const verseNumber = index + 1;
  const item = verse(verseNumber, [['كَلِمَةٌ', `word ${verseNumber}`]]);
  const verseKey = `2:${verseNumber}`;
  return {
    ...item,
    verseKey,
    pageNumber: 3,
    words: item.words.map((w, wordIndex) => ({
      ...w,
      pageNumber: 3,
      lineNumber: verseNumber,
      location: `${verseKey}:${wordIndex + 1}`,
    })),
  };
});

const fatihah: Chapter = {
  id: 1,
  nameSimple: 'Al-Fatihah',
  nameArabic: 'الفاتحة',
  translatedName: 'The Opener',
  versesCount: 7,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: false,
};

const baqarah: Chapter = {
  ...fatihah,
  id: 2,
  nameSimple: 'Al-Baqarah',
  nameArabic: 'البقرة',
  firstPage: 3,
  bismillahPre: true,
};

/** Serve a fixture as printed pages, cut by the page number each verse carries. */
const pagesFrom = (data: readonly Verse[]) => (page: number) => ({
  data: data.filter((item) => item.pageNumber === page),
});

/** Serve a fixture as printed page `only` whatever page numbers it carries; other pages are empty. */
const onEveryPage = (data: readonly Verse[], only: number) => (page: number) => ({
  data: page !== only ? [] : data.map((item) => ({ ...item, pageNumber: page, words: item.words.map((w) => ({ ...w, pageNumber: page })) })),
});

const dailyPortion = (done: string[] = []): DailyPortionState => ({
  settings: { unit: 'ayahs', amount: 3, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false },
  today: { date: '2026-11-08', amountDone: done.length, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 1, longest: 1, graceAvailable: false, graceUsedOn: null },
  portion: { from: '1:1', to: '1:3', keys: ['1:1', '1:2', '1:3'], total: 3, done, remaining: 3 - done.length },
  memorize: null,
  portionError: null,
});

const recitation: AyahAudio[] = verses.map((v) => ({ verseKey: v.verseKey, url: `https://r/${v.verseKey}`, segments: [] }));

const markDone = jest.fn();
const noop = () => undefined;
const actions = {
  playWord: jest.fn(async () => undefined),
  playChapter: jest.fn(async () => undefined),
  toggle: jest.fn(),
  stop: jest.fn(),
};

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

const bg = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

const settleInitialViewability = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 300));
  });

beforeAll(async () => {
  await useReaderPosition.persist.rehydrate();
});

beforeEach(async () => {
  await useReaderPosition.persist.clearStorage();
  jest.clearAllMocks();
  useThemeSettings.setState({ family: 'noor', appearance: 'light', reduceGlass: false });
  useReaderSettings.setState({
    fontScale: 1,
    translationScale: 1,
    script: 'uthmani',
    showTranslation: true,
    showWordMeanings: true,
    showTransliteration: false,
    recallMode: false,
    pronounceOnTap: false,
    tajweed: false,
    readerStyle: 'classic',
    keepScreenOn: false,
    layout: 'wordByWord',
    mushafMotion: 'pages',
    highlightStyle: 'box',
    reciterId: 7,
    reciterKind: 'ayah',
    translationId: 20,
  });
  useReaderPosition.setState({ lastReaderPath: null, lastReaderPaths: {} });
  useTips.setState({ seen: [] });
  useHints.getState().reset();
  usePlayer.setState({ chapter: null, verseKey: null, word: null, playing: false, loading: false, interlude: false, ...actions });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({ data: [fatihah], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useVersesByPage as jest.Mock).mockReturnValue({ data: [] });
  (useDailyPortion as jest.Mock).mockReturnValue({ data: dailyPortion(['1:1']) });
  (useMarkDone as jest.Mock).mockReturnValue({ mutate: markDone });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation });
  (useReciters as jest.Mock).mockReturnValue({
    data: [
      { id: 7, name: 'Mishari Rashid al-`Afasy', style: null, kind: 'ayah', source: 'qf' },
      { id: 2, name: 'AbdulBaset AbdulSamad', style: 'Murattal', kind: 'ayah', source: 'qf' },
    ],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});

describe('follow-along highlight', () => {
  it('highlights the current word in accent and bands the current ayah', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', word: 2, playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(bg('word-1:1:2')).toBe(hl.word);
    expect(bg('word-1:1:1')).toBe(hl.clear);
    expect(bg('band-1:1')).toBe(hl.band);
    expect(bg('band-1:2')).toBe(hl.clear);
  });

  it('still bands the ayah when word timings are missing', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', word: null, playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(bg('band-1:1')).toBe(hl.band);
    for (const id of ['word-1:1:1', 'word-1:1:2', 'word-1:2:1', 'word-1:2:2']) {
      expect(bg(id)).toBe(hl.clear);
    }
  });

  it('fades only the background views, never the Quran text', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', word: 2, playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(bg('word-1:1:2')).toBe(hl.word);
    for (const text of ['ٱللَّهِ', 'بِسْمِ', 'ٱلْحَمْدُ']) {
      const style = StyleSheet.flatten(screen.getByText(text).props.style);
      expect(style.color).toBe(t.ink);
      expect(style.backgroundColor).toBeUndefined();
      expect(style.transitionProperty).toBeUndefined();
    }
  });

  it('re-renders only the playing tile when the word changes', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:2', word: 1, playing: true });
    const renders: Record<string, number> = {};
    const count = (id: string) => {
      renders[id] = (renders[id] ?? 0) + 1;
    };
    await render(
      wrap(
        <>
          {verses.map((v) => (
            <Profiler key={v.verseKey} id={v.verseKey} onRender={count}>
              <VerseTile verse={v} dailyPortion="none" fadeMs={600} onMarkDone={noop} />
            </Profiler>
          ))}
        </>,
      ),
    );
    const before = { ...renders };
    await act(async () => usePlayer.setState({ word: 2 }));
    expect(renders['1:2']).toBe(before['1:2'] + 1);
    expect(renders['1:1']).toBe(before['1:1']);
    expect(renders['1:3']).toBe(before['1:3']);
  });
});

describe('Mushaf layout and glow highlight', () => {
  it('renders Quran lines without glosses or translations when Mushaf is selected', async () => {
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(verses));
    await render(wrap(
      <>
        <ReaderSettingsSheet />
        <ReaderScreen chapter={1} />
      </>,
    ));
    // The reader's own switch offers Mushaf too; this is the one in the settings sheet, drawn after it.
    await fireEvent.press(screen.getAllByRole('radio', { name: 'Mushaf' }).at(-1)!);

    expect(useReaderSettings.getState().layout).toBe('mushaf');
    const line = screen.getByTestId('line-1:1');
    await act(async () => {
      fireEvent(line, 'layout', { nativeEvent: { layout: { width: 360, height: 40, x: 0, y: 0 } } });
    });
    await waitFor(() => {
      expect(screen.getByTestId('mushaf-word-1:1:1')).toBeTruthy();
      expect(screen.getByTestId('mushaf-word-1:1:end')).toBeTruthy();
    });
    expect(screen.queryByText('In (the) name')).toBeNull();
    expect(screen.queryByText('Translation 1')).toBeNull();
    expect(screen.queryByTestId('ring-1:1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tafsir' })).toBeNull();
  });

  it('renders Glow without a word pill and lights the active glyph in the page accent', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', word: 1, playing: true });
    useReaderSettings.setState({ highlightStyle: 'glow' });
    await render(wrap(
      <VerseTile
        verse={verses[0]!}
        dailyPortion="none"
        fadeMs={120}
        onMarkDone={noop}
      />,
    ));

    expect(bg('word-1:1:1')).toBe(withAlpha(hl.accent, 0));
    const style = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(style.color).toBe(hl.accent);
    expect(style.textShadowColor).toBe(withAlpha(hl.accent, 0.8));
    expect(style.textShadowRadius).toBe(10);
    // The halo has room past the glyphs, and the word does not move for it.
    expect(style.paddingHorizontal).toBe(15);
    expect(style.marginHorizontal).toBe(-15);
    // The next word of the playing ayah is ready to fade in: ink now, with a see-through halo.
    const next = StyleSheet.flatten(screen.getByText('ٱللَّهِ').props.style);
    expect(next.color).not.toBe(hl.accent);
    expect(next.textShadowColor).toBe(withAlpha(hl.accent, 0));
  });
});

describe('Mushaf glow', () => {
  it('lights the recited ayah\'s letters in Glow, since the Mushaf follows ayah by ayah', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', word: 1, playing: true, phase: 'ayah' } as never);
    const lines = groupMushafLines(verses).filter((item) => item.type === 'line');
    await render(wrap(
      <>
        {lines.map((line) => (
          <MushafLine key={line.key} item={line} fontScale={1} script="uthmani" tajweed={false} readerStyle="classic" highlightStyle="glow" fadeMs={120} startingVerseKey={null} />
        ))}
      </>,
    ));
    const lit = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(lit.textShadowRadius).toBe(10);
    expect(lit.textShadowColor).not.toMatch(/,0\)$/);
    expect(lit.paddingHorizontal).toBeGreaterThanOrEqual(15);
    // The next ayah is ready to fade in but not lit yet.
    const next = StyleSheet.flatten(screen.getByText('ٱلْحَمْدُ').props.style);
    expect(next.textShadowColor).toMatch(/,0\)$/);
  });
});

describe('reader screen', () => {
  it('shows the surah name, words, glosses and the translation without footnotes', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByRole('header', { name: 'الفاتحة' })).toBeTruthy();
    expect(screen.getByText('In (the) name')).toBeTruthy();
    expect(screen.getByText('Translation 1')).toBeTruthy();
  });

  it('remembers the reader as the last position on open', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1');
  });

  it('plays a pressed word and opens it under its ayah; pressing it again opens the word sheet', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByText('ٱللَّهِ'));
    expect(actions.playWord).toHaveBeenCalledWith('https://audio/1:1:2.mp3');
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByTestId('word-focus-1:1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('word-1:1:2'));
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=1:1:2');
  });

  it('opens ayah actions from the ring, where Mark done marks that ayah', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByTestId('ring-1:2'));
    expect(router.push).toHaveBeenCalledWith('/reader/ayah?key=1:2');

    await render(wrap(<AyahActions verseKey="1:2" />));
    await fireEvent.press(screen.getByText('Mark done'));
    expect(useMarkDone).toHaveBeenCalledWith('l1');
    expect(markDone).toHaveBeenCalledWith('1:2');
    expect(haptics.tick).toHaveBeenCalled();
  });

  it('hides Mark done for done ayahs and ayahs outside the portion', async () => {
    await render(wrap(<AyahActions verseKey="1:1" />));
    expect(screen.queryByText('Mark done')).toBeNull();
    (useDailyPortion as jest.Mock).mockReturnValue({ data: { ...dailyPortion(), portion: null } });
    await render(wrap(<AyahActions verseKey="1:2" />));
    expect(screen.queryByText('Mark done')).toBeNull();
  });

  it('offers Words and roots, which opens the ayah words sheet', async () => {
    await render(wrap(<AyahActions verseKey="1:2" />));
    await fireEvent.press(screen.getByText('Words and roots'));
    expect(router.push).toHaveBeenCalledWith('/reader/ayah-words?key=1:2');
  });

  it('shows a failed recitation in the ayah sheet with a retry', async () => {
    const refetch = jest.fn();
    (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Audio unavailable'), refetch });
    await render(wrap(<AyahActions verseKey="1:2" />));
    expect(screen.getByText("Couldn't load this ayah. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('plays from the chosen ayah', async () => {
    await render(wrap(<AyahActions verseKey="1:2" />));
    await fireEvent.press(screen.getByText('Play from here'));
    expect(actions.playChapter).toHaveBeenCalledWith(1, recitation, '1:2', { meta: { surahName: 'Al-Fatihah', reciterName: 'Mishari Rashid al-`Afasy' } });
    expect(router.back).toHaveBeenCalled();
  });

  it('shows the daily portion chip when this surah is in today’s portion', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByText('1/3')).toBeTruthy();
  });

  it('marks a portion ayah done from its check; a done check is not a button', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByLabelText('Ayah 1 done')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark ayah 1 done' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Mark ayah 2 done' }));
    expect(useMarkDone).toHaveBeenCalledWith('l1');
    expect(markDone).toHaveBeenCalledWith('1:2');
    expect(haptics.tick).toHaveBeenCalled();
  });

  describe('Mark this page read', () => {
    const byPages = (done: string[] = [], unit: 'pages' | 'ayahs' | 'juz' = 'pages'): DailyPortionState => {
      const base = dailyPortion(done);
      return { ...base, settings: { ...base.settings!, unit } };
    };

    it('study list: one button at the end of the page ticks the unticked slice ayat in one request', async () => {
      (useDailyPortion as jest.Mock).mockReturnValue({ data: byPages(['1:1']) });
      await render(wrap(<ReaderScreen chapter={1} />));
      expect(screen.getAllByTestId('page-read-button')).toHaveLength(1);
      await fireEvent.press(screen.getByRole('button', { name: copy.markPageRead }));
      expect(markDone).toHaveBeenCalledTimes(1);
      expect(markDone).toHaveBeenCalledWith({ verseKeys: ['1:2', '1:3'] });
    });

    it('study list: shows the quiet page-read state once every ayah of the page is ticked', async () => {
      (useDailyPortion as jest.Mock).mockReturnValue({ data: byPages(['1:1', '1:2', '1:3']) });
      await render(wrap(<ReaderScreen chapter={1} />));
      expect(screen.getByRole('button', { name: copy.pageRead })).toBeTruthy();
      expect(screen.queryByRole('button', { name: copy.markPageRead })).toBeNull();
    });

    it('is not there when the unit is ayahs, or there is no portion', async () => {
      (useDailyPortion as jest.Mock).mockReturnValue({ data: byPages(['1:1'], 'ayahs') });
      await render(wrap(<ReaderScreen chapter={1} />));
      expect(screen.queryByTestId('page-read-button')).toBeNull();
      await screen.unmount();
      (useDailyPortion as jest.Mock).mockReturnValue({ data: { ...byPages(), portion: null } });
      await render(wrap(<ReaderScreen chapter={1} />));
      expect(screen.queryByTestId('page-read-button')).toBeNull();
    });

    it('scrolling Mushaf: floats the button for the page at the top of the screen', async () => {
      useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
      (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(verses, 1));
      (useDailyPortion as jest.Mock).mockReturnValue({ data: byPages(['1:1']) });
      await render(wrap(<ReaderScreen chapter={1} />));
      await fireEvent.press(await screen.findByRole('button', { name: copy.markPageRead }));
      expect(markDone).toHaveBeenCalledWith({ verseKeys: ['1:2', '1:3'] });
    });

    it('scrolling Mushaf: offers no page button until the reader has reported where it is', async () => {
      mockMuteFreeroam = true;
      try {
        useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
        (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(verses, 1));
        (useDailyPortion as jest.Mock).mockReturnValue({ data: byPages(['1:1']) });
        await render(wrap(<ReaderScreen chapter={1} />));
        await act(async () => {});
        expect(screen.queryByTestId('page-read-button')).toBeNull();
      } finally {
        mockMuteFreeroam = false;
      }
    });

    it('Mushaf pages: floats one button for the page in view', async () => {
      useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'pages' });
      (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(verses));
      (useDailyPortion as jest.Mock).mockReturnValue({ data: byPages(['1:1']) });
      await render(wrap(<ReaderScreen chapter={1} />));
      await fireEvent.press(await screen.findByRole('button', { name: copy.markPageRead }));
      expect(markDone).toHaveBeenCalledWith({ verseKeys: ['1:2', '1:3'] });
    });
  });

  it('keeps a bookmarked ayah in the stored position', async () => {
    await render(wrap(<ReaderScreen chapter={1} initialVerse={2} />));
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=2');
  });

  it('explains a failed recitation fetch and retries it', async () => {
    const refetch = jest.fn();
    (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Audio unavailable'), refetch });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByText(copy.errorAudio)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('keeps Play disabled with no error while the recitation loads', async () => {
    (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByRole('button', { name: 'Play recitation' })).toBeDisabled();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('closes to the Read tab when there is no history', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.replace).toHaveBeenCalledWith('/read');
    (router.canGoBack as jest.Mock).mockReturnValueOnce(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.replace).toHaveBeenCalledWith('/read');
  });

  it('starts the chapter on the first play, then toggles', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play recitation' }));
    expect(actions.playChapter).toHaveBeenCalledWith(1, recitation, undefined, { meta: { surahName: 'Al-Fatihah', reciterName: 'Mishari Rashid al-`Afasy' } });
    await act(async () => usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pause recitation' }));
    expect(actions.toggle).toHaveBeenCalled();
  });

  it('shows the retry card when the verses fail to load', async () => {
    const refetch = jest.fn();
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch });
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows one card when the verses and the recitation both fail, and its Retry asks for everything that failed', async () => {
    const verses = jest.fn();
    const audio = jest.fn();
    const chapterList = jest.fn();
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch: verses });
    (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Offline'), refetch: audio });
    (useChapters as jest.Mock).mockReturnValue({ data: [fatihah], error: new Error('Offline'), refetch: chapterList });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getAllByText('Try again')).toHaveLength(1);
    expect(screen.queryByText(copy.errorAudio)).toBeNull();
    await fireEvent.press(screen.getByText('Try again'));
    expect(verses).toHaveBeenCalledTimes(1);
    expect(audio).toHaveBeenCalledTimes(1);
    expect(chapterList).toHaveBeenCalledTimes(1);
  });

  it('leaves what did not fail alone when the verses are retried', async () => {
    const audio = jest.fn();
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch: jest.fn() });
    (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: audio });
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByText('Try again'));
    expect(audio).not.toHaveBeenCalled();
  });

  it('reads the failure out, and shows no tip while there are no ayat', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(say).toHaveBeenCalledWith(copy.errorVerses);
    say.mockRestore();
    // Real time: fake timers here would stop the animation clock for every test after this one.
    await act(async () => void (await new Promise((done) => setTimeout(done, QUIET_MS + 300))));
    expect(screen.queryByTestId('reader-hints')).toBeNull();
    // The ayat arrive: now the first tip may point at one.
    (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
    await screen.rerender(wrap(<ReaderScreen chapter={1} />));
    expect(await screen.findByTestId('reader-hints', {}, { timeout: QUIET_MS + 1500 })).toBeTruthy();
  }, 15000);

  it('reads the verses with the chosen translation', async () => {
    useReaderSettings.setState({ translationId: 85 });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(useVerses).toHaveBeenCalledWith(1, 85);
  });
});

describe('leaving the reader', () => {
  const BISMILLAH = 'b1 b2 b3 b4';

  it('renders the Mushaf as a paged book, not the word-by-word list', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));

    expect(screen.getByTestId('mushaf-pager')).toBeTruthy();
    expect(screen.queryByTestId('reader-list')).toBeNull();
  });

  it('opens the Mushaf with the glass dock, and tapping the page hides it for immersive reading', async () => {
    useReaderSettings.setState({ layout: 'mushaf', motionChosen: true });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));

    // One chrome system: the dock replaces the old toolbar stack and the Mushaf overlay.
    expect(screen.queryByTestId('reader-bottom-stack')).toBeNull();
    expect(screen.queryByTestId('mushaf-overlay')).toBeNull();
    expect(screen.getByTestId('reader-dock')).toBeTruthy();
    for (const name of ['Play recitation', 'Meaning', 'Listen']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.queryByTestId('page-panel')).toBeNull();
    await act(async () => { await Promise.resolve(); });
    await fireEvent.press(screen.getByTestId('reader-page-background'));
    expect(screen.getByTestId('reader-dock-wrap').props.pointerEvents).toBe('none');
  });

  it('opens the Aa Page panel from the dock; All settings opens the reader settings', async () => {
    useReaderSettings.setState({ layout: 'mushaf', motionChosen: true });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));

    await fireEvent.press(screen.getByTestId('dock-panel'));
    expect(screen.getByTestId('page-panel')).toBeTruthy();
    expect(screen.getByTestId('paper-auto')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('panel-settings'));
    expect(router.push).toHaveBeenLastCalledWith('/reader/settings');
    // Choosing an item closes the panel.
    expect(screen.queryByTestId('page-panel')).toBeNull();
  });

  it('the X in the Page panel header closes it', async () => {
    useReaderSettings.setState({ layout: 'mushaf', motionChosen: true });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));
    await fireEvent.press(screen.getByTestId('dock-panel'));
    const close = screen.getByTestId('page-panel-close');
    expect(close.props.accessibilityLabel).toBeTruthy();
    await fireEvent.press(close);
    expect(screen.queryByTestId('page-panel')).toBeNull();
  });

  it('A+ in the panel switches turned pages to Scroll', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'pages', motionChosen: true });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));
    await fireEvent.press(screen.getByTestId('dock-panel'));
    await fireEvent.press(screen.getByTestId('text-larger'));
    expect(useReaderSettings.getState().mushafMotion).toBe('scroll');
  });

  it('keeps the printed Mushaf page perfectly static when the chrome disappears', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} />));

    const before = JSON.stringify(screen.getByTestId('mushaf-page-3').props.style);
    await act(async () => { await Promise.resolve(); });
    await fireEvent.press(screen.getByTestId('reader-page-background'));

    expect(screen.getByTestId('reader-dock-wrap').props.pointerEvents).toBe('none');
    // The chrome fades, but the page's frame (padding / height) must not change by a single point.
    expect(JSON.stringify(screen.getByTestId('mushaf-page-3').props.style)).toBe(before);
  });

  it('puts the surah banner on the page that holds verse 1, once', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} />));

    expect(screen.getAllByTestId('mushaf-chapter-header')).toHaveLength(1);
    // The name is in the page header as well as the panel; the panel is the one under test here.
    expect(within(screen.getByTestId('mushaf-chapter-header')).getByTestId('surah-banner-glyph', { includeHiddenElements: true }).props.children).toBe(surahNameGlyph(2));
    expect(screen.getAllByTestId('mushaf-page-surah').length).toBeGreaterThan(0);
    // The page sets the basmala in the Madinah face, so it carries the font's own marks.
    expect(screen.getByText(BISMILLAH)).toBeTruthy();
  });

  it('gives each printed page its own footer with the page number', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    const pagedVerses = baqarahVerses.slice(0, 3).map((item, index) => {
      const pageNumber = index < 2 ? 3 : 4;
      const lineNumber = index < 2 ? index + 1 : 1;
      return {
        ...item,
        pageNumber,
        words: item.words.map((w) => ({ ...w, pageNumber, lineNumber })),
      };
    });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: pagedVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(pagedVerses));
    const first = await render(wrap(<ReaderScreen chapter={2} />));
    const footer = screen.getByTestId('mushaf-page-footer-3');
    expect(within(footer).getByText('3')).toBeTruthy();
    // The number sits in a reserved strip in normal flow — never absolutely positioned over
    // the text, which is what made it overlap the last line on surah-heavy pages like 603.
    expect(StyleSheet.flatten(footer.parent?.props.style)?.position).not.toBe('absolute');
    await first.unmount();

    // Opening at the ayah on page 4 turns the book to page 4.
    await render(wrap(<ReaderScreen chapter={2} initialVerse={3} />));
    expect(within(screen.getByTestId('mushaf-page-footer-4')).getByText('4')).toBeTruthy();
  });

  it('turns the Mushaf page with the recitation, but not just after the Learner turned one by hand', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    const pagedVerses = baqarahVerses.slice(0, 3).map((item, index) => {
      const pageNumber = index < 2 ? 3 : 4;
      const lineNumber = index < 2 ? index + 1 : 1;
      return { ...item, pageNumber, words: item.words.map((w) => ({ ...w, pageNumber, lineNumber })) };
    });
    const onPage4 = pagedVerses[2].verseKey;
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: pagedVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(pagedVerses));
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    try {
      await render(wrap(<ReaderScreen chapter={2} />));
      (haptics.tick as jest.Mock).mockClear();

      // The Learner turns a page themselves: the recitation reaching page 4 leaves the book alone.
      await act(async () => {
        fireEvent(screen.getByTestId('mushaf-pager'), 'scrollBeginDrag');
      });
      await act(async () => {
        usePlayer.setState({ chapter: 2, verseKey: onPage4, word: null, playing: true, phase: 'recitation' });
      });
      expect(haptics.tick).not.toHaveBeenCalled();

      // Once the pause has passed, the next ayah brings the book along again.
      now.mockReturnValue(1_000_000 + FOLLOW_PAUSE_MS + 1);
      await act(async () => {
        usePlayer.setState({ verseKey: pagedVerses[0].verseKey });
      });
      await act(async () => {
        usePlayer.setState({ verseKey: onPage4 });
      });
      expect(haptics.tick).toHaveBeenCalledTimes(1);
    } finally {
      now.mockRestore();
    }
  });

  it('Mushaf view fades the other ayahs of the surah while one is recited, when the reader asks for it', async () => {
    useReaderSettings.setState({ layout: 'mushaf', dimWhilePlaying: true });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} initialVerse={12} />));
    const faded = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style).opacity === 0.38;
    expect(faded('mushaf-word-2:11:1')).toBe(false);
    await act(async () => usePlayer.setState({ playing: true, verseKey: '2:12' }));
    expect(faded('mushaf-word-2:11:1')).toBe(true);
    expect(faded('mushaf-word-2:12:1')).toBe(false);
    await act(async () => usePlayer.setState({ playing: false }));
    expect(faded('mushaf-word-2:11:1')).toBe(false);
    useReaderSettings.setState({ dimWhilePlaying: false });
  });

  it('highlights only the ayah the reader opened at', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} initialVerse={12} />));
    await act(async () => {
      screen.getAllByTestId(/^line-/, { includeHiddenElements: true }).forEach((line) => {
        fireEvent(line, 'layout', { nativeEvent: { layout: { width: 360, height: 40, x: 0, y: 0 } } });
      });
    });
    expect(bg('mushaf-word-surface-2:12:1')).toBe(hl.band);
    expect(bg('mushaf-word-surface-2:11:1')).toBe('transparent');
  });

  it('opens at the top without ?verse= (or at ayah 1)', async () => {
    await render(wrap(<ReaderScreen chapter={1} initialVerse={1} />));
    const calls = (FlashList as unknown as jest.Mock).mock.calls;
    expect(calls[0][0].initialScrollIndex).toBeUndefined();
  });

  it('keeps this surah’s recitation playing when the reader closes', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:2', playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    await screen.unmount();
    expect(actions.stop).not.toHaveBeenCalled();
    expect(usePlayer.getState()).toMatchObject({ chapter: 1, verseKey: '1:2', playing: true });
  });

  it('leaves another surah’s recitation alone', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    await screen.unmount();
    expect(actions.stop).not.toHaveBeenCalled();
  });

  it('saves the playing ayah as the place to continue from on close', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:3', playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    await screen.unmount();
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=3');
  });

  it('saves the first ayah on screen on close when nothing plays', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await settleInitialViewability();
    const onViewableItemsChanged = screen.getByTestId('reader-list').props.onViewableItemsChanged as (info: {
      viewableItems: { item: Verse }[];
    }) => void;
    await act(async () => onViewableItemsChanged({ viewableItems: [{ item: verses[1] }] }));
    await screen.unmount();
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=2');
  });

  it('keeps the last ayah seen when no ayah reaches the visibility threshold', async () => {
    await render(wrap(<ReaderScreen chapter={1} initialVerse={1} />));
    await settleInitialViewability();
    const onViewableItemsChanged = screen.getByTestId('reader-list').props.onViewableItemsChanged as (info: {
      viewableItems: { item: Verse }[];
    }) => void;
    await act(async () => onViewableItemsChanged({ viewableItems: [{ item: verses[1] }] }));
    // Inside a tall ayah nothing is viewable; it must not fall back to the opening ayah.
    await act(async () => onViewableItemsChanged({ viewableItems: [] }));
    await screen.unmount();
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=2');
  });

  it('saves the position when the app goes to the background', async () => {
    const listeners: ((s: AppStateStatus) => void)[] = [];
    const original = AppState.addEventListener;
    AppState.addEventListener = ((_type: string, cb: (s: AppStateStatus) => void) => {
      listeners.push(cb);
      return { remove: jest.fn() };
    }) as typeof AppState.addEventListener;
    try {
      await render(wrap(<ReaderScreen chapter={1} />));
      await settleInitialViewability();
      const onViewableItemsChanged = screen.getByTestId('reader-list').props.onViewableItemsChanged as (info: {
        viewableItems: { item: Verse }[];
      }) => void;
      await act(async () => onViewableItemsChanged({ viewableItems: [{ item: verses[2] }] }));
      await act(async () => listeners.forEach((l) => l('background')));
      expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=3');
    } finally {
      AppState.addEventListener = original;
    }
  });

  it('does not bring back a position cleared by sign-out', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => useReaderPosition.setState({ lastReaderPath: null }));
    await screen.unmount();
    expect(useReaderPosition.getState().lastReaderPath).toBeNull();
  });

  it('falls back to “Surah N” and the basmala when the chapter list fails', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(screen.getByRole('header', { name: 'Surah 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Surah 2, surah and juz map' })).toBeTruthy();
    expect(screen.getByText(BISMILLAH)).toBeTruthy();
  });

  it('shows no basmala for surahs 1 and 9 when the chapter list fails', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch: jest.fn() });
    for (const chapter of [1, 9]) {
      await render(wrap(<ReaderScreen chapter={chapter} />));
      expect(screen.getByRole('header', { name: `Surah ${chapter}` })).toBeTruthy();
      expect(screen.queryByText(BISMILLAH)).toBeNull();
      await screen.unmount();
    }
  });
});

describe('word sheet', () => {
  it('shows the word with its transliteration and meaning, and plays it', async () => {
    await render(wrap(<WordSheet loc="1:1:2" />));
    expect(screen.getByRole('header', { name: 'ٱللَّهِ' })).toBeTruthy();
    expect(screen.getByTestId('word-sheet-hero')).toBeTruthy();
    expect(screen.getByTestId('word-actions-card')).toBeTruthy();
    expect(screen.getByText('ٱللَّهِ')).toBeTruthy();
    expect(screen.getByText('tr-(of) Allah')).toBeTruthy();
    expect(screen.getByText('(of) Allah')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(actions.playWord).toHaveBeenCalledWith('https://audio/1:1:2.mp3');
  });
});

describe('word sheet states', () => {
  it('shows the verses error with a retry', async () => {
    const refetch = jest.fn();
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Offline'), refetch });
    await render(wrap(<WordSheet loc="1:1:2" />));
    expect(screen.getByText("Couldn't load this word. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('says so when the word is not in the loaded verses', async () => {
    await render(wrap(<WordSheet loc="1:1:9" />));
    expect(screen.getByText('This word couldn’t be found')).toBeTruthy();
  });

  it('treats an empty location as not found', async () => {
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, error: null, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="" />));
    expect(useVerses).toHaveBeenCalledWith(0, 20);
    expect(screen.getByText('This word couldn’t be found')).toBeTruthy();
  });
});

describe('reader dock', () => {
  it('keeps one glass dock at the bottom of the Study list, with Words and Meaning', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByTestId('reader-bottom-stack')).toBeNull();
    expect(screen.getByTestId('reader-dock')).toBeTruthy();
    expect(screen.getByTestId('dock-words')).toBeTruthy();
    expect(screen.getByTestId('dock-meaning')).toBeTruthy();
    // Pages / Scroll belongs to the Mushaf.
    expect(screen.queryByTestId('dock-motion')).toBeNull();
  });

  it('Meaning shows and hides the translation in Study', async () => {
    useReaderSettings.setState({ showTranslation: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByTestId('dock-meaning'));
    expect(useReaderSettings.getState().showTranslation).toBe(false);
    useReaderSettings.setState({ showTranslation: true });
  });

  it('Listen opens the Listen screen', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByTestId('dock-listen'));
    expect(router.push).toHaveBeenLastCalledWith('/reader/listen');
  });

  it('Pages and Scroll switch how the Mushaf moves', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'pages', motionChosen: true });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));
    await fireEvent.press(screen.getByTestId('dock-motion'));
    expect(useReaderSettings.getState().mushafMotion).toBe('scroll');
  });

  it('asks Pages or Scroll on the first Mushaf open', async () => {
    useReaderSettings.setState({ layout: 'mushaf', motionChosen: false });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(screen.getByTestId('motion-chooser')).toBeTruthy();
    useReaderSettings.setState({ motionChosen: true });
  });

  it('keeps the dock and mic out from under the first-run chooser, so Start reading takes the tap', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'pages', motionChosen: false });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(screen.getByTestId('motion-chooser')).toBeTruthy();
    // The dock (and the mic inside it) is not drawn at all while the chooser is up.
    expect(screen.queryByTestId('reader-dock-wrap')).toBeNull();
    expect(screen.queryByTestId('reader-dock')).toBeNull();
    // And the chooser sits above the dock's layer in case anything else is.
    expect(StyleSheet.flatten(screen.getByTestId('motion-chooser').props.style).zIndex).toBeGreaterThan(5);
    await fireEvent.press(screen.getByTestId('motion-scroll'));
    await fireEvent.press(screen.getByTestId('motion-start'));
    expect(useReaderSettings.getState().mushafMotion).toBe('scroll');
    expect(screen.queryByTestId('motion-chooser')).toBeNull();
    expect(screen.getByTestId('reader-dock')).toBeTruthy();
  });
});

describe('turning the phone in Study', () => {
  afterEach(() => jest.restoreAllMocks());

  it('brings the ayah that was at the top back under the header', async () => {
    const turnTo = (width: number, height: number) =>
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    useReaderSettings.setState({ layout: 'wordByWord' });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    turnTo(393, 852);
    await render(wrap(<ReaderScreen chapter={2} />));
    const list = (FlashList as unknown as jest.Mock).mock.lastCall[0].ref.current;
    const ayah = list.getLayout(4);
    const top = -(FlashList as unknown as jest.Mock).mock.lastCall[0].initialScrollIndexParams.viewOffset;
    const scrollToIndex = jest.spyOn(list, 'scrollToIndex').mockResolvedValue(undefined);
    await fireEvent.scroll(screen.getByTestId('reader-list'), {
      nativeEvent: {
        contentOffset: { x: 0, y: list.getFirstItemOffset() + ayah.y - top + 10 },
        contentSize: { width: 393, height: 5000 },
        layoutMeasurement: { width: 393, height: 852 },
      },
    });
    expect(scrollToIndex).not.toHaveBeenCalled();
    turnTo(852, 393);
    await screen.rerender(wrap(<ReaderScreen chapter={2} />));
    const sideways = (FlashList as unknown as jest.Mock).mock.lastCall[0].initialScrollIndexParams.viewOffset;
    expect(scrollToIndex).toHaveBeenCalledTimes(1);
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 4, viewPosition: 0, viewOffset: sideways, animated: false });
  });
});

describe('reader chrome by platform', () => {
  afterEach(() => {
    mockSwift = true;
  });

  it('draws the header and dock in SwiftUI on iOS, over the same React Native list', async () => {
    await render(wrap(<ReaderScreen chapter={1} initialVerse={3} />));
    expect(screen.getAllByTestId('chrome-bar').length).toBeGreaterThan(0);
    expect(screen.getByTestId('reader-dock')).toBeTruthy();
    expect(screen.getByTestId('reader-list')).toBeTruthy();
    const first = (FlashList as unknown as jest.Mock).mock.calls[0][0];
    // Header 44, the reading mode switch 52, and 8 of air.
    expect(first.initialScrollIndexParams.viewOffset).toBe(-104);
  });

  it('draws the React Native chrome elsewhere, with the same buttons', async () => {
    mockSwift = false;
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryAllByTestId('chrome-bar')).toHaveLength(0);
    for (const name of ['Back', 'Play recitation', 'Meaning', 'Listen']) expect(screen.getByRole('button', { name })).toBeTruthy();
  });
});

describe('distraction-free reader chrome', () => {
  afterEach(() => jest.restoreAllMocks());

  it('hides the header as soon as scrolling starts, and ignores a page tap', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    const header = () => screen.getByTestId('reader-header-chrome', { includeHiddenElements: true });
    const list = () => (FlashList as unknown as jest.Mock).mock.calls.at(-1)![0];
    expect(header().props.pointerEvents).toBe('box-none');
    await act(async () => list().onScrollBeginDrag());
    expect(header().props.pointerEvents).toBe('none');
  });

  it('tucks the whole top bar away when the recitation starts, and brings it back when it pauses', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    const header = () => screen.getByTestId('reader-header-chrome', { includeHiddenElements: true });
    expect(header().props.pointerEvents).toBe('box-none');
    await act(async () => usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true }));
    expect(header().props.pointerEvents).toBe('none');
    await act(async () => usePlayer.setState({ playing: false }));
    expect(header().props.pointerEvents).toBe('box-none');
  });

  it('slides the top bar up by its whole height, mode switch included, so none of it is left showing', async () => {
    mockSwift = false;
    const interpolate = jest.spyOn(Animated.Value.prototype, 'interpolate');
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => screen.getByTestId('reader-header-chrome', { includeHiddenElements: true }).props.onLayout({ nativeEvent: { layout: { height: 160 } } }));
    const slides = interpolate.mock.calls
      .map(([config]) => config.outputRange[1])
      .filter((to): to is number => typeof to === 'number' && to < 0);
    expect(slides.at(-1)).toBeLessThanOrEqual(-160);
    mockSwift = true;
  });

  it('moves the glass panel off with the native buttons on iOS, so no empty bar is left behind', async () => {
    const interpolate = jest.spyOn(Animated.Value.prototype, 'interpolate');
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getAllByTestId('chrome-bar').length).toBeGreaterThan(0);
    const slides = interpolate.mock.calls
      .map(([config]) => config.outputRange[1])
      .filter((to): to is number => typeof to === 'number' && to < 0);
    expect(slides.at(-1)).toBeLessThanOrEqual(-(44 + 52));
  });

  it('keeps the top bar away while a tapped word interrupts the recitation', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    const header = () => screen.getByTestId('reader-header-chrome', { includeHiddenElements: true });
    await act(async () => usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true }));
    await act(async () => usePlayer.setState({ playing: false, interlude: true }));
    expect(header().props.pointerEvents).toBe('none');
    await act(async () => usePlayer.setState({ playing: true, interlude: false }));
    expect(header().props.pointerEvents).toBe('none');
  });

  it('leaves the top bar up when the recitation starts under a screen reader', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    await act(async () => usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true }));
    expect(screen.getByTestId('reader-header-chrome', { includeHiddenElements: true }).props.pointerEvents).toBe('box-none');
  });

  it('does not toggle chrome when a word is tapped', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    await fireEvent.press(screen.getByTestId('word-1:1:1'));
    expect(screen.getByTestId('reader-header-chrome', { includeHiddenElements: true }).props.pointerEvents).toBe('box-none');
    expect(screen.getByTestId('word-focus-1:1')).toBeTruthy();
  });

  it('the hint shows above the first ayah until a word is touched, then never again', async () => {
    useReaderSettings.setState({ threadHintSeen: false });
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText(copy.studyHint)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('word-1:1:1'));
    expect(screen.queryByText(copy.studyHint)).toBeNull();
    expect(useReaderSettings.getState().threadHintSeen).toBe(true);
    await screen.unmount();
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByText(copy.studyHint)).toBeNull();
  });

  it('shows no credit line under the surah: credits live in Settings', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByText(copy.creditWordsAndRoots, { exact: false })).toBeNull();
    expect(screen.queryByText(copy.creditTranslation('Sahih'), { exact: false })).toBeNull();
  });

  it('neither the hint nor the credit shows in Mushaf or Free roam', async () => {
    useReaderSettings.setState({ threadHintSeen: false, layout: 'mushaf' });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(verses));
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByText(copy.studyHint)).toBeNull();
    expect(screen.queryByText(copy.creditWordsAndRoots, { exact: false })).toBeNull();
    await screen.unmount();
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(verses, 1));
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByText(copy.studyHint)).toBeNull();
    expect(screen.queryByText(copy.creditWordsAndRoots, { exact: false })).toBeNull();
  });

  it('the root thread clears when the layout changes and when the reader closes', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    await fireEvent.press(screen.getByTestId('word-1:1:1'));
    expect(useRootThread.getState().loc).toBe('1:1:1');
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(verses));
    await act(async () => useReaderSettings.getState().setLayout('mushaf'));
    expect(useRootThread.getState().loc).toBeNull();
    await act(async () => useReaderSettings.getState().setLayout('wordByWord'));
    await fireEvent.press(screen.getByTestId('word-1:1:2'));
    expect(useRootThread.getState().loc).toBe('1:1:2');
    await screen.unmount();
    expect(useRootThread.getState().loc).toBeNull();
  });

  it('does not toggle chrome when a tip button is tapped', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    // A hint shows once the page has been quiet for a moment.
    await fireEvent.press(await screen.findByTestId('hint-reader.ayah-not-now', {}, { timeout: 4000 }));
    expect(screen.getByTestId('reader-header-chrome', { includeHiddenElements: true }).props.pointerEvents).toBe('box-none');
    expect(useHints.getState().skips['reader.ayah']).toBe(1);
  });

  it('keeps chrome shown while a screen reader is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    await fireEvent.press(screen.getByTestId('reader-page-background'));
    expect(screen.getByTestId('reader-header-chrome', { includeHiddenElements: true }).props.pointerEvents).toBe('box-none');
  });

  it('restores header chrome when scrolling back up or returning to the top after a short drag', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    await render(wrap(<ReaderScreen chapter={1} />));
    await act(async () => { await Promise.resolve(); });
    const header = () => screen.getByTestId('reader-header-chrome', { includeHiddenElements: true });
    const list = () => (FlashList as unknown as jest.Mock).mock.calls.at(-1)![0];

    // Start dragging and make a tiny downward nudge (< 24px so bar.collapsed never flipped to true)
    await act(async () => list().onScrollBeginDrag());
    await act(async () => list().onScroll({ nativeEvent: { contentOffset: { x: 0, y: 100 } } }));
    await act(async () => list().onScroll({ nativeEvent: { contentOffset: { x: 0, y: 110 } } }));
    expect(header().props.pointerEvents).toBe('none');

    // Scrolling back up brings the header back even though bar.collapsed stayed false
    await act(async () => list().onScroll({ nativeEvent: { contentOffset: { x: 0, y: 70 } } }));
    expect(header().props.pointerEvents).toBe('box-none');
  });

  it('configures Word-by-Word FlashList for smooth 60fps scrolling with item-type bucketing and no offset jump', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    const listProps = (FlashList as unknown as jest.Mock).mock.calls.at(-1)![0];
    expect(listProps.scrollEventThrottle).toBe(16);
    expect(listProps.drawDistance).toBe(750);
    expect(listProps.maintainVisibleContentPosition).toEqual({ disabled: true });
    expect(typeof listProps.getItemType).toBe('function');
    expect(listProps.getItemType(verses[0])).toBe('verse-xs');
  });
});

describe('reader settings sheet: script', () => {
  beforeEach(() => useReaderSettings.setState({ script: 'uthmani' }));

  it('offers all four described script choices, and the selection is kept', async () => {
    await render(wrap(<ReaderSettingsSheet />));
    expect(screen.getByTestId('script-option-uthmani').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('script-option-naskh')).toBeTruthy();
    expect(screen.getByTestId('script-option-imlaei')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('script-option-indopak'));
    expect(useReaderSettings.getState().script).toBe('indopak');
    expect(screen.getByTestId('script-option-indopak').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('the verses on the screen change script at once', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(StyleSheet.flatten(screen.getAllByText('بِسْمِ')[0]!.props.style).fontFamily).toBe('AmiriQuran');
    await act(async () => useReaderSettings.setState({ script: 'indopak' }));
    expect(StyleSheet.flatten(screen.getAllByText('بِسْمِ')[0]!.props.style).fontFamily).toBe('NotoNastaliqUrdu');
  });

  it.each(['imlaei', 'indopak'] as const)('disables Tajweed colours for %s script', async (script) => {
    await act(async () => useReaderSettings.setState({ script, tajweed: true }));
    await render(wrap(<ReaderSettingsSheet />));
    await fireEvent.press(screen.getByTestId('settings-tab-aids'));
    const toggle = screen.getByTestId('tajweed-switch');
    expect(toggle.props.disabled).toBe(true);
    expect(toggle.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Tajweed colours need the Uthmani or Naskh script.')).toBeTruthy();
  });
});

describe('reader settings sheet', () => {
  it('offers the Mushaf style in Freeroam, where the printed page is scrolled', async () => {
    await act(async () => useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' }));
    await render(wrap(<ReaderSettingsSheet />));
    expect(screen.getByRole('button', { name: 'Mushaf style' })).toBeTruthy();
    await act(async () => useReaderSettings.setState({ layout: 'wordByWord' }));
    expect(screen.queryByRole('button', { name: 'Mushaf style' })).toBeNull();
  });

  it('steps both text sizes and toggles translation and word meanings', async () => {
    await render(wrap(<ReaderSettingsSheet />));
    await fireEvent.press(screen.getByRole('button', { name: 'Larger text' }));
    expect(useReaderSettings.getState().fontScale).toBeCloseTo(1.1);
    await act(async () => useReaderSettings.setState({ fontScale: 1.6 }));
    await fireEvent.press(screen.getByRole('button', { name: 'Larger text' }));
    expect(useReaderSettings.getState().fontScale).toBeCloseTo(1.6);
    await act(async () => useReaderSettings.setState({ fontScale: 0.9 }));
    await fireEvent.press(screen.getByRole('button', { name: 'Smaller text' }));
    expect(useReaderSettings.getState().fontScale).toBeCloseTo(0.85);
    await fireEvent.press(screen.getByTestId('settings-tab-meaning'));
    await fireEvent(screen.getByRole('switch', { name: 'Show translation' }), 'valueChange', false);
    expect(useReaderSettings.getState().showTranslation).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Larger translation text' }));
    expect(useReaderSettings.getState().translationScale).toBeCloseTo(1.1);
    // The gloss and the transliteration are two switches, the same state the show pill and the dock's Words use.
    await fireEvent(screen.getByRole('switch', { name: copy.wordLineTranslit }), 'valueChange', true);
    expect(useReaderSettings.getState()).toMatchObject({ showWordMeanings: true, showTransliteration: true });
    await fireEvent(screen.getByRole('switch', { name: copy.readerWordMeanings }), 'valueChange', false);
    expect(useReaderSettings.getState()).toMatchObject({ showWordMeanings: false, showTransliteration: true });
  });

  it('selects a translation and page style from their radio rows', async () => {
    await render(wrap(<ReaderSettingsSheet />));
    await fireEvent.press(screen.getByTestId('settings-tab-meaning'));
    await fireEvent.press(screen.getByRole('radio', { name: 'M.A.S. Abdel Haleem' }));
    expect(useReaderSettings.getState().translationId).toBe(85);
    expect(screen.getByRole('radio', { name: 'M.A.S. Abdel Haleem' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('Hausa')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Abubakar Mahmood Jummi' }));
    expect(useReaderSettings.getState().translationId).toBe(115);
    await fireEvent.press(screen.getByTestId('settings-tab-page'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Night' }));
    expect(useReaderSettings.getState().readerStyle).toBe('night');
    expect(screen.getByRole('radio', { name: 'Night' }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('switches reciter without stopping playback, so the player carries on in the new voice', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true });
    await render(wrap(<ReciterSheet />));
    await fireEvent.press(screen.getByText('AbdulBaset AbdulSamad'));
    expect(useReaderSettings.getState().reciterId).toBe(2);
    expect(actions.stop).not.toHaveBeenCalled();
  });

  it('shows the live preview card and resets customized visual settings on demand', async () => {
    // These tests read in Box; start this one from the real defaults, where Glow is the highlight.
    useReaderSettings.setState({ highlightStyle: 'glow' });
    await render(wrap(<ReaderSettingsSheet />));
    expect(screen.getByTestId('reader-settings-preview')).toBeTruthy();
    expect(screen.getByTestId('reader-settings-reset').props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(screen.getByRole('button', { name: 'Larger text' }));
    expect(useReaderSettings.getState().fontScale).toBeCloseTo(1.1);
    expect(screen.getByTestId('reader-settings-reset').props.accessibilityState).toMatchObject({ disabled: false });

    await fireEvent.press(screen.getByRole('button', { name: 'Reset text size to 100%' }));
    expect(useReaderSettings.getState().fontScale).toBe(1);

    await fireEvent.press(screen.getByRole('radio', { name: 'Night' }));
    expect(useReaderSettings.getState().readerStyle).toBe('night');
    await fireEvent.press(screen.getByTestId('reader-settings-reset'));
    expect(useReaderSettings.getState().readerStyle).toBe('classic');
    expect(screen.getByTestId('reader-settings-reset').props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('mounts OfflineMushafSheet without infinite re-renders and lists all 30 Juz packs', async () => {
    await render(wrap(<OfflineMushafSheet />));
    expect(screen.getByRole('header', { name: 'Offline Mushaf' })).toBeTruthy();
    expect(screen.getByText('Madinah Mushaf Fonts')).toBeTruthy();
    expect(screen.getByText('Juz 1')).toBeTruthy();
    expect(screen.getByText('Juz 30')).toBeTruthy();
  });
});

describe('reader keep-awake preference', () => {
  it('activates the tagged keep-awake hook only while the preference is on', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(useKeepAwake).not.toHaveBeenCalled();
    await act(async () => useReaderSettings.setState({ keepScreenOn: true }));
    expect(useKeepAwake).toHaveBeenCalledWith('jariya-reader');
    await screen.unmount();
  });
});

describe('reader translation presentation', () => {
  it('draws Hausa translations in the normal left-to-right reading font', async () => {
    useReaderSettings.setState({ translationId: 115, translationScale: 1.2 });
    await render(wrap(<ReaderScreen chapter={1} />));
    const text = screen.getByText('Translation 1');
    const style = StyleSheet.flatten(text.props.style);
    expect(style.fontFamily).toBe('InstrumentSans-Regular');
    expect(style.writingDirection).not.toBe('rtl');
    expect(style.textAlign).not.toBe('right');
    expect(style.fontSize).toBeCloseTo(14.5 * 1.2);
  });
});

describe('reader page-style contrast', () => {
  it.each([
    ['night', '#15171A', '#D7B56D'],
    ['highContrast', '#FFFFFF', '#000000'],
  ] as const)('keeps highlights and the ayah ring readable in %s mode', async (readerStyle, background, accent) => {
    useReaderSettings.setState({ readerStyle });
    usePlayer.setState({ chapter: 1, verseKey: '1:1', word: 1, playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(bg('reader-root')).toBe(background);
    expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).backgroundColor).toBe(withAlpha(accent, 0.26));
    expect(StyleSheet.flatten(screen.getByTestId('ring-view-1:1').props.style).borderColor).toBe(accent);
  });
});

describe('guided session in the reader', () => {
  afterEach(() => useDailySession.setState({ byLearner: {} }));

  it('shows the session bar under the header while the read step is current', async () => {
    useDailySession.getState().start('l1', localDate(), ['read', 'reflect']);
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByText('Step 1 of 2 · Read')).toBeTruthy();
    expect(screen.getByText('Read 1 of 3')).toBeTruthy();
  });

  it('shows no bar without a session', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByText(/Step 1 of/)).toBeNull();
  });

  it('leaves room for the bar above the first ayah', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    const plain = StyleSheet.flatten(screen.getByTestId('reader-list').props.contentContainerStyle).paddingTop;
    await screen.unmount();
    useDailySession.getState().start('l1', localDate(), ['read', 'reflect']);
    await render(wrap(<ReaderScreen chapter={1} />));
    const withBar = StyleSheet.flatten(screen.getByTestId('reader-list').props.contentContainerStyle).paddingTop;
    expect(withBar - plain).toBe(64);
  });
});

describe('user-friendly reader controls', () => {
  it('plays a specific ayah in one tap from its header button', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play ayah 1:2' }));
    expect(actions.playChapter).toHaveBeenCalledWith(1, recitation, '1:2', { meta: { surahName: 'Al-Fatihah', reciterName: 'Mishari Rashid al-`Afasy' } });
  });

  it('switches to the Mushaf in one tap from the header, which the strip does not repeat, and offers Next surah at the end', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: [fatihah, baqarah], isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByRole('button', { name: 'Next surah: Al-Baqarah' })).toBeTruthy();
    expect(screen.getByTestId('study-strip')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Switch to Mushaf view' })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerLayoutMushaf }));
    expect(useReaderSettings.getState().layout).toBe('mushaf');
  });

  it('shows inline word transliteration when enabled in settings', async () => {
    useReaderSettings.setState({ showTransliteration: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByText('tr-In (the) name')).toBeTruthy();
  });

  it('shows a Return to playing ayah pill when scrolled away', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:3', playing: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    await settleInitialViewability();
    const onViewableItemsChanged = screen.getByTestId('reader-list').props.onViewableItemsChanged as (info: {
      viewableItems: { item: Verse }[];
    }) => void;
    await act(async () => onViewableItemsChanged({ viewableItems: [{ item: verses[0] }] }));
    expect(screen.getByRole('button', { name: 'Return to playing ayah 1:3' })).toBeTruthy();
  });

  it('the show pill tells the truth when transliteration is on and the translation is off', async () => {
    useReaderSettings.setState({ showTranslation: false, showTransliteration: true, showWordMeanings: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByRole('button', { name: copy.studyShowLabelTranslitOnly })).toBeTruthy();
  });

  it('the show pill steps Meaning, Translit., Arabic; the dock Words toggle keeps the gloss apart', async () => {
    useReaderSettings.setState({ showTranslation: true, showTransliteration: false, showWordMeanings: true });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByRole('button', { name: copy.studyShowLabelMeaning })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('study-show'));
    expect(useReaderSettings.getState()).toMatchObject({ showTranslation: true, showTransliteration: true, showWordMeanings: true });
    expect(screen.getByRole('button', { name: copy.studyShowLabelTranslit })).toBeTruthy();
    expect(screen.getByText('tr-In (the) name')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('study-show'));
    expect(useReaderSettings.getState()).toMatchObject({ showTranslation: false, showTransliteration: false, showWordMeanings: false });
    expect(screen.getByRole('button', { name: copy.studyShowLabelArabic })).toBeTruthy();
    // Arabic means nothing underneath; Words can bring the gloss back, and the pill then says so.
    await fireEvent.press(screen.getByTestId('dock-words'));
    expect(screen.getByRole('button', { name: copy.studyShowLabelArabicGloss })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('study-show'));
    expect(useReaderSettings.getState()).toMatchObject({ showTranslation: true, showTransliteration: false });
    // Words: the gloss under each word, on and off, leaving the show step alone.
    await fireEvent.press(screen.getByTestId('dock-words'));
    expect(useReaderSettings.getState()).toMatchObject({ showWordMeanings: false, showTranslation: true });
    await fireEvent.press(screen.getByTestId('dock-words'));
    expect(useReaderSettings.getState().showWordMeanings).toBe(true);
    // The ayah key opens the ayah's actions.
    await fireEvent.press(screen.getByTestId('ayah-key-1:1'));
    expect(router.push).toHaveBeenCalledWith('/reader/ayah?key=1:1');
  });

  it('Known words and Tap-to-Hear moved from the quick bar to Reading aids', async () => {
    useReaderSettings.setState({ showKnownWords: true, pronounceOnTap: false });
    await render(wrap(<ReaderSettingsSheet />));
    await fireEvent.press(screen.getByTestId('settings-tab-aids'));
    await fireEvent(screen.getByTestId('known-words-switch'), 'valueChange', false);
    expect(useReaderSettings.getState().showKnownWords).toBe(false);
    await fireEvent(screen.getByTestId('tap-to-hear-switch'), 'valueChange', true);
    expect(useReaderSettings.getState().pronounceOnTap).toBe(true);
    useReaderSettings.setState({ showKnownWords: true, pronounceOnTap: false });
  });

  it('Auto Scroll starts from the Aa Page panel in Study, shows its pace bar, and Stop ends it', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.queryByTestId('auto-scroll-bar')).toBeNull();
    await fireEvent.press(screen.getByTestId('dock-panel'));
    await fireEvent.press(screen.getByTestId('switch-autoscroll'));
    expect(screen.getByTestId('auto-scroll-bar')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(copy.autoScrollStop));
    expect(screen.queryByTestId('auto-scroll-bar')).toBeNull();
  });

  it('Recall can cover the Arabic instead of the meaning, and a tap shows the word', async () => {
    useReaderSettings.setState({ recallMode: true, recallHide: 'meaning' });
    // What Recall covers is chosen in Reader settings › Reading aids.
    await render(wrap(<ReaderSettingsSheet />));
    await fireEvent.press(screen.getByTestId('settings-tab-aids'));
    await fireEvent.press(screen.getByRole('radio', { name: copy.recallHideArabic }));
    expect(useReaderSettings.getState().recallHide).toBe('arabic');
    await screen.unmount();
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByTestId('recall-arabic-mask-1:1:1')).toBeTruthy();
    expect(screen.queryByTestId('recall-mask-1:1:1')).toBeNull();
    expect(screen.getByText('In (the) name')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('word-1:1:1'));
    expect(screen.queryByTestId('recall-arabic-mask-1:1:1')).toBeNull();
    useReaderSettings.setState({ recallMode: false, recallHide: 'meaning' });
  });

  it('supports Recall tap-to-reveal mode, Tap-to-Hear in place, and the ayah key row', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    // Recall is a switch in the Aa Page panel (the quick bar is gone).
    expect(screen.queryByLabelText('Word-by-word study controls')).toBeNull();
    await fireEvent.press(screen.getByTestId('dock-panel'));
    await fireEvent.press(screen.getByTestId('switch-recall'));
    await fireEvent.press(screen.getByTestId('dock-panel'));
    expect(useReaderSettings.getState().recallMode).toBe(true);
    expect(screen.getByTestId('recall-mask-1:1:1')).toBeTruthy();
    expect(screen.queryByText('In (the) name')).toBeNull();

    // Tapping masked word reveals its meaning & plays its audio without leaving the page
    await fireEvent.press(screen.getByTestId('word-1:1:1'));
    expect(screen.queryByTestId('recall-mask-1:1:1')).toBeNull();
    expect(screen.getByText('In (the) name')).toBeTruthy();
    expect(actions.playWord).toHaveBeenCalledWith('https://audio/1:1:1.mp3');
    expect(router.push).not.toHaveBeenCalled();

    // Tap-to-Hear lives in Reader settings › Reading aids: tapping a word pronounces it in place
    await act(async () => useReaderSettings.getState().setPronounceOnTap(true));
    expect(useReaderSettings.getState().pronounceOnTap).toBe(true);
    await fireEvent.press(screen.getByTestId('word-1:1:2'));
    expect(actions.playWord).toHaveBeenCalledWith('https://audio/1:1:2.mp3');
    expect(router.push).not.toHaveBeenCalled();

    // Each ayah shows two buttons, play and more; the rest live in the ayah sheet.
    expect(screen.getByRole('button', { name: 'Play ayah 1:2' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Loop ayah 1:2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open tafsir for ayah 1:2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Words and roots for ayah 1:2' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share or copy ayah 1:2' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'More actions for ayah 1:2' }));
    expect(router.push).toHaveBeenCalledWith('/reader/ayah?key=1:2');
  });

  it('the switch is under the header in every layout', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByTestId('reading-mode-switch')).toBeTruthy();
    await screen.unmount();

    useReaderSettings.setState({ layout: 'mushaf' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(screen.getByTestId('reading-mode-switch')).toBeTruthy();
    await screen.unmount();

    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(baqarahVerses, 2));
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(screen.getByTestId('reading-mode-switch')).toBeTruthy();
    // Choosing Study from Free roam leaves it.
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerModeStudy }));
    expect(useReaderSettings.getState().layout).toBe('wordByWord');
  });

  it('content starts below the header and the switch', async () => {
    await render(wrap(<ReaderScreen chapter={1} />));
    const study = StyleSheet.flatten(screen.getByTestId('reader-list').props.contentContainerStyle).paddingTop;
    // Header 44, switch 52, and 8 of air.
    expect(study).toBeGreaterThanOrEqual(104);
    await screen.unmount();

    useReaderSettings.setState({ layout: 'mushaf' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(StyleSheet.flatten(screen.getByTestId('mushaf-page-scroll-3').props.contentContainerStyle).paddingTop).toBeGreaterThanOrEqual(112);
    await screen.unmount();

    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(baqarahVerses, 2));
    await render(wrap(<ReaderScreen chapter={2} />));
    expect(StyleSheet.flatten(screen.getByTestId('freeroam-list').props.contentContainerStyle).paddingTop).toBeGreaterThanOrEqual(64 + 52);
  });

  it('keeps the Mushaf pager scrollable, with no page zoom, and clears the 2-line header', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(pagesFrom(baqarahVerses));
    await render(wrap(<ReaderScreen chapter={2} />));

    const pager = screen.getByTestId('mushaf-pager');
    expect(pager.props.scrollEnabled).not.toBe(false);
    expect(screen.queryByLabelText('Reset page zoom')).toBeNull();

    const page = StyleSheet.flatten(screen.getByTestId('mushaf-page-scroll-3').props.contentContainerStyle);
    expect(page.paddingTop).toBeGreaterThanOrEqual(60);
  });

  describe('Study while the rest of a long surah loads', () => {
    const loading = { data: undefined, isLoading: true, error: null, refetch: jest.fn() };
    beforeEach(() => {
      useReaderSettings.setState({ layout: 'wordByWord' });
      (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
      (useVerses as jest.Mock).mockReturnValue(loading);
      (useChapterStart as jest.Mock).mockReturnValue(baqarahVerses.slice(0, 5));
    });
    afterEach(() => (useChapterStart as jest.Mock).mockReturnValue(undefined));

    it('shows the first ayat, and says more are coming where the surah would end', async () => {
      await render(wrap(<ReaderScreen chapter={2} />));
      expect(screen.getByTestId('band-2:1')).toBeTruthy();
      expect(screen.queryByTestId('band-2:6')).toBeNull();
      expect(screen.getByTestId('study-more-loading')).toBeTruthy();
      expect(screen.queryByText(/^Next: /)).toBeNull();
    });

    it('waits when it opens at an ayah that is not among them', async () => {
      await render(wrap(<ReaderScreen chapter={2} initialVerse={9} />));
      expect(screen.queryByTestId('reader-list')).toBeNull();
    });

    it('keeps them, with a way to try again, when the rest fail', async () => {
      const refetch = jest.fn();
      (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('offline'), refetch });
      await render(wrap(<ReaderScreen chapter={2} />));
      expect(screen.getByTestId('band-2:1')).toBeTruthy();
      expect(screen.queryByTestId('band-2:6')).toBeNull();
      expect(screen.getByTestId('study-more-failed')).toBeTruthy();
      expect(screen.queryByTestId('study-more-loading')).toBeNull();
    });

    it('shows one card, whose Retry asks for both, when the rest and the recitation fail', async () => {
      const ayat = jest.fn();
      const audio = jest.fn();
      (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('offline'), refetch: ayat });
      (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: new Error('offline'), refetch: audio });
      await render(wrap(<ReaderScreen chapter={2} />));
      expect(screen.getByTestId('band-2:1')).toBeTruthy();
      expect(screen.getByText(copy.errorVerses)).toBeTruthy();
      expect(screen.queryByText(copy.errorAudio)).toBeNull();
      expect(screen.queryByTestId('study-more-failed')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
      expect(ayat).toHaveBeenCalledTimes(1);
      expect(audio).toHaveBeenCalledTimes(1);
    });
  });

  it('renders Freeroam as a continuous page scroll with a header strip, and switches back to Study', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    // The scroll is page-driven: the per-surah verse fetch is still loading and nothing waits on it.
    (useVerses as jest.Mock).mockReturnValue({ data: undefined, isLoading: true, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(baqarahVerses, 2));
    await render(wrap(<ReaderScreen chapter={2} />));

    expect(screen.getByTestId('freeroam-list')).toBeTruthy();
    expect(screen.getByTestId('freeroam-page-2')).toBeTruthy();
    expect(screen.queryByTestId('freeroam-pyramid-canvas')).toBeNull();
    expect(screen.queryByTestId('mushaf-pager')).toBeNull();
    expect(screen.getByTestId('freeroam-header')).toBeTruthy();
    expect(screen.getByText('Al-Baqarah')).toBeTruthy();
    // Freeroam's own bar plays; the Study view's audio pill does not float over it.
    expect(screen.queryByTestId('reader-bottom-stack')).toBeNull();

    // Search is left out of the MVP, so the header offers no way into it.
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(router.replace).toHaveBeenCalledWith('/read');
  });

  it('selects and lights the whole ayah on tap in Freeroam, without playing it, and a second tap clears it', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(baqarahVerses, 2));
    (actions.playChapter as jest.Mock).mockClear();
    await render(wrap(<ReaderScreen chapter={2} />));

    const surface = () => StyleSheet.flatten(screen.getByTestId('mushaf-word-surface-2:2:1').props.style)?.backgroundColor;
    expect(surface()).toBe('transparent');
    await fireEvent.press(screen.getByTestId('mushaf-word-2:2:1'));
    expect(surface()).not.toBe('transparent');
    expect(actions.playChapter).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('mushaf-word-2:2:1'));
    expect(surface()).toBe('transparent');
  });

  it('opens the meaning ribbon for a tapped ayah in Scroll, and its close button puts it away', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll', motionChosen: true });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(baqarahVerses, 2));
    await render(wrap(<ReaderScreen chapter={2} />));

    expect(screen.queryByTestId('meaning-ribbon')).toBeNull();
    await fireEvent.press(screen.getByTestId('mushaf-word-2:2:1'), { nativeEvent: { pageY: 300 } });
    expect(screen.getByTestId('meaning-ribbon')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('meaning-ribbon-close'));
    expect(screen.queryByTestId('meaning-ribbon')).toBeNull();
  });

  it('opens Freeroam at the page of the requested ayah', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], isLoading: false, error: null });
    (useVerses as jest.Mock).mockReturnValue({ data: baqarahVerses, isLoading: false, error: null, refetch: jest.fn() });
    (useVersesByPage as jest.Mock).mockImplementation(onEveryPage(baqarahVerses, 42));
    await render(wrap(<ReaderScreen chapter={2} initialVerse={255} />));

    // Al-Baqarah 2:255 (Ayat al-Kursi) is on printed page 42; the list opens there, not at page 1.
    expect(screen.getByTestId('freeroam-page-42')).toBeTruthy();
    expect(screen.queryByTestId('freeroam-page-1')).toBeNull();
  });
});
