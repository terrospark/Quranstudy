import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Read from '../../app/(tabs)/read';
import { useIsFocused } from 'expo-router';
import { useActiveLearnerId, useChapters, useJuzs, useMe, usePageVerses, useVerses } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import { useReaderPosition } from '../../src/state/readerPosition';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() }, useIsFocused: jest.fn(() => true) }));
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

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };

beforeEach(() => {
  (useIsFocused as jest.Mock).mockReturnValue(true);
  (useMe as jest.Mock).mockReturnValue({ data: undefined });
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  (useChapters as jest.Mock).mockReturnValue({
    data: [{ id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', translatedName: 'The Opener', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false }],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
  (useJuzs as jest.Mock).mockReturnValue({ data: [{ number: 1, verseMapping: { 1: '1-7' } }], isLoading: false, error: null, refetch: jest.fn() });
  (useReadingStats as jest.Mock).mockReturnValue({ data: undefined });
  (useVerses as jest.Mock).mockReturnValue({ data: undefined });
  (usePageVerses as jest.Mock).mockReturnValue({ data: undefined });
  useReaderPosition.setState({ lastReaderPath: null });
});

it('shows the paper Read layout and switches the index menu between Surahs, Juz and Pages', async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Read')).toBeTruthy();
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Surahs, choose index' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Juz' }));
  expect(screen.getByText('Juz 1')).toBeTruthy();
  expect(screen.queryByText('Al-Fatihah')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Juz, choose index' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Pages' }));
  expect(screen.getByText('Page 1')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show pages 51 through 100' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Show pages 51 through 100' }));
  expect(screen.getByText('Page 51')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Pages, choose index' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Surahs' }));
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
});

it('opens search and the Go to sheet from the title actions', async () => {
  const { router } = jest.requireMock('expo-router') as { router: { navigate: jest.Mock } };
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
  expect(router.navigate).toHaveBeenCalledWith('/search');
  await fireEvent.press(screen.getByRole('button', { name: 'Go to' }));
  expect(screen.getByRole('tab', { name: 'Ayah key' })).toBeTruthy();
});

it('shows one Continue card with the saved verse translation and resumes that position', async () => {
  const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
  useReaderPosition.setState({ lastReaderPath: '/reader/1?verse=7' });
  (useReadingStats as jest.Mock).mockReturnValue({
    data: { chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-17' }] },
  });
  (useVerses as jest.Mock).mockReturnValue({
    data: [{ verseNumber: 7, verseKey: '1:7', translations: [{ text: 'Guide us to the straight path.' }] }],
  });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  const card = screen.getByRole('button', { name: 'Continue reading Al-Fatihah, 1:7' });
  expect(screen.getByText('Guide us to the straight path.')).toBeTruthy();
  expect(screen.getAllByText('Resume')).toHaveLength(1);
  await fireEvent.press(card);
  expect(router.push).toHaveBeenCalledWith('/reader/1?verse=7');
});

it('mounts the surah list on the tab’s first focus, not before', async () => {
  (useIsFocused as jest.Mock).mockReturnValue(false);
  const { rerender } = await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Read')).toBeTruthy();
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  (useIsFocused as jest.Mock).mockReturnValue(true);
  await rerender(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
});
