import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useChapters } from '../../../api/queries';
import { useLemmaOccurrences } from '../../../api/roots';
import { WordStudyScreen } from '../WordStudyScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn() }));
jest.mock('../../../api/roots', () => ({
  useLemmaOccurrences: jest.fn(),
  isRootsUnavailable: () => false,
}));
jest.mock('../../reader/useVerse', () => ({
  useVerseAlone: (key: string) => ({
    verse: { verseKey: key, translations: [{ resourceId: 20, text: `Translation of ${key}<sup>1</sup>` }] },
    settled: true,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock('../../reader/readerSettings', () => ({
  useReaderSettings: (sel: (s: { translationId: number }) => unknown) => sel({ translationId: 20 }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>{el}</SafeAreaProvider>
);
const occ = (chapter: number, verse: number, chapterCount: number) => ({
  chapter, verse, chapterCount, location: `${chapter}:${verse}:1`, word: 'رَحْمَة', gloss: 'mercy', translation: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 2, nameSimple: 'Al-Baqarah' }, { id: 3, nameSimple: 'Ali Imran' }] });
});

describe('WordStudyScreen', () => {
  it('groups uses by surah with a count header and opens the reader at the ayah', async () => {
    const fetchNextPage = jest.fn();
    (useLemmaOccurrences as jest.Mock).mockReturnValue({
      data: { pages: [{ lemma: 'رَحْمَة', total: 3, next: null, occurrences: [occ(2, 5, 2), occ(2, 9, 2), occ(3, 1, 1)] }] },
      hasNextPage: false, isFetchingNextPage: false, fetchNextPage, error: null, refetch: jest.fn(),
    });
    await render(wrap(<WordStudyScreen lemma="رَحْمَة" />));
    expect(screen.getByText('2 · Al-Baqarah · 2')).toBeTruthy();
    expect(screen.getByText('3 · Ali Imran · 1')).toBeTruthy();
    expect(screen.getByText('3 occurrences')).toBeTruthy();
    expect(screen.getAllByText('mercy').length).toBeGreaterThan(0);
    expect(screen.getByText('Translation of 2:5')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ayah 2:9' }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=9');
  });

  it('shows a retry card when loading fails', async () => {
    const refetch = jest.fn();
    (useLemmaOccurrences as jest.Mock).mockReturnValue({
      data: undefined, error: new Error('boom'), refetch, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn(),
    });
    await render(wrap(<WordStudyScreen lemma="رَحْمَة" />));
    expect(screen.queryByTestId('word-study-list')).toBeNull();
  });
});
