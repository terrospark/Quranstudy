import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Verse } from '../../../api/types';
import { useActiveLearnerId, useMarkDone, useRecitation, useDailyPortion } from '../../../api/queries';
import { copy } from '../../../copy';
import { AyahActions } from '../AyahActions';
import { VerseTile } from '../VerseTile';
import { WordSheet } from '../WordSheet';
import { useUserHighlights } from '../userHighlights';
import { READER_VISUAL_DEFAULTS, useReaderSettings } from '../readerSettings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(() => 'L1'),
  useChapters: jest.fn(() => ({ data: [{ id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', revelationPlace: 'makkah' }] })),
  useMarkDone: jest.fn(() => ({ mutate: jest.fn() })),
  useRecitation: jest.fn(() => ({ data: undefined, error: null, refetch: jest.fn() })),
  useDailyPortion: jest.fn(() => ({ data: undefined })),
}));
jest.mock('../useNowPlayingMeta', () => ({ useNowPlayingMeta: () => ({}) }));
jest.mock('../useVerse', () => ({
  ...jest.requireActual('../useVerse'),
  useVerse: () => ({
    verse: {
      verseKey: '1:1',
      words: [{
        location: '1:1:1',
        position: 1,
        textUthmani: 'بِسْمِ',
        textIndopak: 'بِسْمِ',
        audioUrl: null,
        transliteration: { text: 'bismi' },
        translation: { text: 'In the name' },
      }],
    },
    settled: true,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: jest.fn(() => ({ data: [] })),
  useWordGrammar: jest.fn(() => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() })),
  useWordRoot: jest.fn(() => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() })),
  useLemma: jest.fn(() => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() })),
  isRootsUnavailable: () => false,
}));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: jest.fn(() => ({ data: { lemmas: [] } })),
  useVocabWord: jest.fn(() => ({ data: undefined })),
  useStartWord: jest.fn(() => ({ mutate: jest.fn(), isPending: false, isSuccess: false })),
}));
jest.mock('../../roots/WordRootSection', () => ({ WordRootSection: () => null }));
jest.mock('../../roots/WordGrammarSection', () => ({ WordGrammarLine: () => null, WordLemmaSection: () => null }));
jest.mock('../follow', () => ({ ...jest.requireActual('../follow'), measureAndReport: jest.fn() }));
jest.mock('../../../audio/player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { create } = require('zustand');
  return { usePlayer: create(() => ({ verseKey: null, word: null, cursor: null, chapter: null })) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    {el}
  </SafeAreaProvider>
);
const verse = {
  verseKey: '1:1',
  verseNumber: 1,
  words: [{
    position: 1,
    charType: 'word',
    textUthmani: 'بِسْمِ',
    textIndopak: 'بِسْمِ',
    translation: { text: 'In the name', languageName: 'english' },
    transliteration: { text: 'bismi', languageName: 'english' },
    audioUrl: null,
    location: '1:1:1',
  }],
  translations: [],
} as unknown as Verse;
const noop = () => undefined;

beforeEach(() => {
  useUserHighlights.setState({ words: [], ayahs: [] });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useMarkDone as jest.Mock).mockReturnValue({ mutate: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: null, refetch: jest.fn() });
  (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
});

beforeEach(() => useReaderSettings.setState({ ...READER_VISUAL_DEFAULTS, showTranslation: false }));

describe('user highlight controls', () => {
  it('toggles the ayah highlight from AyahActions', async () => {
    await render(wrap(<AyahActions verseKey="1:1" />));

    await fireEvent.press(screen.getByRole('button', { name: copy.highlightAyah }));
    expect(useUserHighlights.getState().ayahs).toEqual(['1:1']);

    await fireEvent.press(screen.getByRole('button', { name: copy.removeHighlight }));
    expect(useUserHighlights.getState().ayahs).toEqual([]);
  });

  it('cycles ayah memorization status and shares the ayah from AyahActions', async () => {
    const { Share } = require('react-native');
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const { useBookmarks } = require('../../../state/bookmarks');
    useBookmarks.getState().clear();

    await render(wrap(<AyahActions verseKey="1:1" />));
    await fireEvent.press(screen.getByRole('button', { name: 'Memorize: Start learning' }));
    expect(useBookmarks.getState().getMemo('1:1')).toBe('learning');

    await fireEvent.press(screen.getByRole('button', { name: 'Memorize: Learning (tap for Memorized)' }));
    expect(useBookmarks.getState().getMemo('1:1')).toBe('memorized');
    expect(screen.getByRole('button', { name: 'Memorized ✓' })).toBeTruthy();

    expect(screen.getByTestId('ayah-share-template')).toBeTruthy();
    expect(screen.getByTestId('ayah-share-card-green')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('share-card-theme-night'));
    expect(screen.getByTestId('ayah-share-card-night')).toBeTruthy();

    // The picture's shape: it fits the ayah until the reader asks for a square or a story.
    const card = () => screen.getByTestId('ayah-share-card-night');
    const minHeight = () => StyleSheet.flatten(card().props.style).minHeight;
    await fireEvent(card(), 'layout', { nativeEvent: { layout: { width: 300, height: 200, x: 0, y: 0 } } });
    expect(minHeight()).toBeUndefined();
    await fireEvent.press(screen.getByTestId('share-card-shape-square'));
    expect(minHeight()).toBe(300);
    await fireEvent.press(screen.getByTestId('share-card-shape-story'));
    expect(minHeight()).toBe(533);
    await fireEvent.press(screen.getByTestId('share-card-shape-fit'));
    expect(minHeight()).toBeUndefined();

    // Detailed Hifz tracker card: repetitions, target selector, and confidence review
    expect(screen.getByTestId('hifz-tracker-card')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hifz-rep-target-5'));
    expect(useBookmarks.getState().getMemoDetail('1:1').repsTarget).toBe(5);
    await fireEvent.press(screen.getByTestId('hifz-rep-increment'));
    expect(useBookmarks.getState().getMemoDetail('1:1').repsCompleted).toBe(1);
    await fireEvent.press(screen.getByTestId('hifz-confidence-easy'));
    expect(useBookmarks.getState().getMemoDetail('1:1').confidence).toBe('easy');
    expect(useBookmarks.getState().getMemoDetail('1:1').reviewsCount).toBe(1);
    expect(useBookmarks.getState().getMemoDetail('1:1').nextReviewAt).toBeGreaterThan(Date.now());

    // No picture can be made under jest, so the older share takes over.
    await fireEvent.press(screen.getByRole('button', { name: copy.shareAyah }));
    expect(shareSpy).toHaveBeenCalled();
    shareSpy.mockRestore();
  });

  it('toggles the word highlight from WordSheet', async () => {
    await render(wrap(<WordSheet loc="1:1:1" />));

    await fireEvent.press(screen.getByRole('button', { name: copy.highlightWord }));
    expect(useUserHighlights.getState().words).toEqual(['1:1:1']);

    await fireEvent.press(screen.getByRole('button', { name: copy.removeHighlight }));
    expect(useUserHighlights.getState().words).toEqual([]);
  });

  it('shows the marked word box and ayah band from store state', async () => {
    useUserHighlights.setState({ words: ['1:1:1'], ayahs: ['1:1'] });

    await render(
      <VerseTile
        verse={verse}
        dailyPortion="none"
        fadeMs={0}
        onMarkDone={noop}
      />,
    );

    const markedWord = screen.getByLabelText('bismi: In the name');
    expect(StyleSheet.flatten(markedWord.props.style).boxShadow).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('band-1:1').props.style).borderColor).toBeTruthy();
  });
});
