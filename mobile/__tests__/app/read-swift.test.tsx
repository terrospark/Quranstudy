import { localDate } from '../../src/api/dates';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Read from '../../app/(tabs)/read';
import { useActiveLearnerId, useChapters, useJuzs, useMe, usePageVerses, useVerses } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import type { Chapter, ReadingStats } from '../../src/api/types';
import { useReaderPosition } from '../../src/state/readerPosition';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() }, useIsFocused: () => true }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  usePageVerses: jest.fn(),
  useVerses: jest.fn(),
}));
jest.mock('../../src/api/reading', () => ({
  ...jest.requireActual('../../src/api/reading'),
  useReadingStats: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapter = (id: number, nameSimple: string, versesCount: number, place = 'makkah'): Chapter => ({
  id, nameSimple, nameArabic: '', translatedName: '', versesCount, revelationPlace: place, firstPage: 1, bismillahPre: false,
});
const chapters = [chapter(1, 'Al-Fatihah', 7), chapter(2, 'Al-Baqarah', 286, 'madinah'), chapter(3, 'Ali Imran', 200, 'madinah')];
const stats: ReadingStats = {
  ayatRead: 748,
  points: 894_700,
  seconds: 16 * 3600 + 30 * 60,
  chapters: [
    { chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-01' },
    { chapter: 2, read: 2, lastVerse: 2, lastDate: localDate() },
  ],
};
const query = <T,>(data: T) => ({ data, isLoading: false, error: null, refetch: jest.fn() });
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const ui = (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>
    <Read />
  </SafeAreaProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  useReaderPosition.setState({ lastReaderPath: null });
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1', displayName: 'Aisha' }] } });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(query(chapters));
  (useJuzs as jest.Mock).mockReturnValue(query([{ number: 1, verseMapping: { 1: '1-7', 2: '1-141' } }]));
  (usePageVerses as jest.Mock).mockReturnValue(query([]));
  (useVerses as jest.Mock).mockReturnValue(query([
    { verseNumber: 2, verseKey: '2:2', translations: [{ text: 'This is the selected translation.' }] },
  ]));
  (useReadingStats as jest.Mock).mockReturnValue(query(stats));
});

type Mod = { $type: string; params: unknown[] };

describe('Read home in SwiftUI', () => {
  it('uses the Read title and omits the former stats and streak strips', async () => {
    await render(ui);
    expect(screen.getByTestId('read-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: ['Read'] })]));
    expect(screen.queryByText('894.7k')).toBeNull();
    expect(screen.queryByText('16h 30m')).toBeNull();
    expect(screen.queryByText('12%')).toBeNull();
    expect(screen.queryByTestId('stats-row')).toBeNull();
  });

  it('renders one Continue card with the saved ayah translation and resumes its reader path', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/2?verse=2' });
    await render(ui);
    expect(screen.getByTestId('read-continue-card-swift')).toBeTruthy();
    expect(screen.getByText('Al-Baqarah · 2:2')).toBeTruthy();
    expect(screen.getByText('This is the selected translation.')).toBeTruthy();
    const card = screen.getByRole('button', { name: 'Continue reading Al-Baqarah, 2:2' });
    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=2');
  });

  it('renders editorial Surah rows with partial progress and hairline separators, without progress rings', async () => {
    await render(ui);
    expect(screen.getByText('7 āyāt · Makkah')).toBeTruthy();
    expect(screen.getByText('200 āyāt · Madinah')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('button', { name: /^1\. Al-Fatihah/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
  });

  it('offers Surahs, Juz and Pages from the index menu', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Surahs, choose index' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Juz' }));
    expect(screen.getByText('Juz 1')).toBeTruthy();
    expect(screen.getByText('Starts at 1:1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Juz, choose index' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pages' }));
    expect(screen.getByText('Page 1')).toBeTruthy();
  });

  it('the Search and Go to actions remain available', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
    expect(router.navigate).toHaveBeenCalledWith('/search');
    await fireEvent.press(screen.getByRole('button', { name: 'Go to' }));
    expect(screen.getByRole('tab', { name: 'Ayah key' })).toBeTruthy();
  });

  it('opens Juz rows at their mapped starting verse', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Surahs, choose index' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Juz' }));
    await fireEvent.press(screen.getByRole('button', { name: /^Juz 1/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/1?verse=1');
  });
});
