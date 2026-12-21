import type { ReactElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useActiveLearnerId, useChapters } from '../../../api/queries';
import { useReadingStats } from '../../../api/reading';
import { useVocabWords } from '../../../api/vocab';
import { waitFor } from '../../../test-utils/waitFor';
import type { Chapter, ReadingStats } from '../../../api/types';
import { AllWords } from '../AllWords';
import { resetAllHints, useHints } from '../../hints';
import { LengthSheet } from '../LengthSheet';
import { WordsBySurah } from '../WordsBySurah';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useChapters: jest.fn() }));
jest.mock('../../../api/reading', () => ({
  ...jest.requireActual('../../../api/reading'),
  useReadingStats: jest.fn(),
}));
jest.mock('../../../api/vocab', () => ({
  ...jest.requireActual('../../../api/vocab'),
  useVocabWords: jest.fn(),
}));
jest.mock('@shopify/flash-list', () => {
  const actual = jest.requireActual('@shopify/flash-list');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react');
  return { ...actual, FlashList: jest.fn((props: object) => createElement(actual.FlashList, props)) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const fatihah: Chapter = {
  id: 1,
  nameSimple: 'Al-Fatihah',
  nameArabic: 'الفاتحة',
  translatedName: 'The Opening',
  versesCount: 7,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: false,
};
const baqarah: Chapter = { ...fatihah, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286 };

const stats: ReadingStats = {
  ayatRead: 7,
  points: 100,
  seconds: 10,
  chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-10' }],
};

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [fatihah, baqarah], isLoading: false, error: null, refetch: jest.fn() });
  (useReadingStats as jest.Mock).mockReturnValue({ data: stats, isLoading: false, error: null, refetch: jest.fn() });
});

describe('WordsBySurah', () => {
  it('Start is disabled until a recent card is chosen, then opens the length sheet with that range', async () => {
    await render(wrap(<WordsBySurah />));
    const start = screen.getByRole('button', { name: 'Start practice' });
    expect(start.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole('button', { name: /Al-Fatihah/ }));
    expect(screen.getByRole('button', { name: 'Start practice' }).props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=meaning&chapter=1&from=1&to=7');
  });

  it('the custom steppers clamp from, to and the surah number', async () => {
    await render(wrap(<WordsBySurah />));
    await fireEvent.press(screen.getByRole('button', { name: 'Increase amount, Surah' }));
    expect(screen.getByRole('button', { name: 'Start practice' }).props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=meaning&chapter=2&from=1&to=1');

    // From cannot exceed versesCount (7 for Al-Fatihah); To cannot go below From.
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease amount, Surah' }));
    for (let i = 0; i < 10; i++) await fireEvent.press(screen.getByRole('button', { name: 'Increase amount, From ayah' }));
    for (let i = 0; i < 10; i++) await fireEvent.press(screen.getByRole('button', { name: 'Decrease amount, To ayah' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=meaning&chapter=1&from=7&to=7');
  });

  it('leaves for the Practice tab when there is no history', async () => {
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await render(wrap(<WordsBySurah />));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.replace).toHaveBeenCalledWith('/learn');
  });
});

describe('LengthSheet', () => {
  it('20 words pushes the quiz with that count and the incoming params', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ mode: 'audio', chapter: '2', from: '1', to: '5' });
    await render(wrap(<LengthSheet />));
    await fireEvent.press(screen.getByRole('button', { name: '20 words' }));
    expect(router.push).toHaveBeenCalledWith('/practice/quiz?mode=audio&count=20&chapter=2&from=1&to=5');
  });

  it('10 words works with no incoming range, defaulting the mode to meaning', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    await render(wrap(<LengthSheet />));
    await fireEvent.press(screen.getByRole('button', { name: '10 words' }));
    expect(router.push).toHaveBeenCalledWith('/practice/quiz?mode=meaning&count=10');
  });
});

describe('AllWords', () => {
  const page = (words: { lemma: string; gloss: string; pos: string; state: 'new' | 'learning' | 'mastered' }[], next: string | null, total: number) => ({
    data: { pages: [{ words: words.map((w) => ({ ...w, streak: 0, dueOn: null, example: '1:1:1', occurrences: 1234 })), next, total, topShare: 0.54 }], pageParams: [null] },
    error: null,
    refetch: jest.fn(),
    hasNextPage: next !== null,
    fetchNextPage: jest.fn(),
  });

  it('shows the total and the words', async () => {
    resetAllHints();
    (useVocabWords as jest.Mock).mockReturnValue(page([{ lemma: 'a', gloss: 'book', pos: 'N', state: 'new' }], null, 1));
    await render(wrap(<AllWords />));
    expect(screen.getByText('1 words')).toBeTruthy();
    expect(screen.getByText('×1,234')).toBeTruthy();
    expect(screen.getByLabelText('a, book, New, 1,234 occurrences')).toBeTruthy();
    expect(screen.getByText('The 100 most frequent words make up 54% of the Qur’an')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'a, book, New, 1,234 occurrences' }));
    expect(router.push).toHaveBeenCalledWith('/practice/word?lemma=a');
    expect(useHints.getState().done).toContain('practice.word');
  });

  it('typing refetches by search after the debounce', async () => {
    (useVocabWords as jest.Mock).mockReturnValue(page([], null, 0));
    await render(wrap(<AllWords />));
    await fireEvent.changeText(screen.getByLabelText('Search words'), 'mercy');
    expect(useVocabWords).toHaveBeenLastCalledWith('L1', { state: 'all', q: undefined, pos: 'all', sort: 'frequency' });
    await waitFor(() => expect(useVocabWords).toHaveBeenLastCalledWith('L1', { state: 'all', q: 'mercy', pos: 'all', sort: 'frequency' }));
  });

  it('the filter switches state', async () => {
    (useVocabWords as jest.Mock).mockReturnValue(page([], null, 0));
    await render(wrap(<AllWords />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Mastered' }));
    expect(useVocabWords).toHaveBeenLastCalledWith('L1', { state: 'mastered', q: undefined, pos: 'all', sort: 'frequency' });
  });

  it('filters by part of speech and switches between frequency and A–Z', async () => {
    (useVocabWords as jest.Mock).mockReturnValue(page([], null, 0));
    await render(wrap(<AllWords />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Nouns' }));
    expect(useVocabWords).toHaveBeenLastCalledWith('L1', { state: 'all', q: undefined, pos: 'N', sort: 'frequency' });
    await fireEvent.press(screen.getByRole('radio', { name: 'A–Z' }));
    expect(useVocabWords).toHaveBeenLastCalledWith('L1', { state: 'all', q: undefined, pos: 'N', sort: 'alpha' });
  });

  it('reaching the end of the list fetches the next page', async () => {
    const result = page([{ lemma: 'a', gloss: 'book', pos: 'N', state: 'new' }], 'a', 2);
    (useVocabWords as jest.Mock).mockReturnValue(result);
    await render(wrap(<AllWords />));
    const list = screen.getByTestId('all-words-list');
    await act(async () => list.props.onEndReached());
    expect(result.fetchNextPage).toHaveBeenCalled();
  });
});
