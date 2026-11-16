import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Read from '../../app/(tabs)/read';
import { useIsFocused } from 'expo-router';
import { useActiveLearnerId, useChapters, useJuzs, useMe } from '../../src/api/queries';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useIsFocused: jest.fn(() => true) }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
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
});

it('switches between the surah and juz lists, each keeping its own scroll offset', async () => {
  jest.useFakeTimers();
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Read the Quran')).toBeTruthy();
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();

  const scroll = screen.getByTestId('large-title-scroll');
  // The jest ScrollView mock shares one scrollTo mock across instances.
  const scrollTo = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;
  scrollTo.mockClear();
  // The scroll handler keeps the offset on the UI thread; nothing is scheduled on JS.
  await act(async () => fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 30 } } }));

  await fireEvent.press(screen.getByRole('tab', { name: 'Juz' }));
  await act(async () => jest.runOnlyPendingTimers());
  expect(screen.getByText('Juz 1')).toBeTruthy();
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });

  await fireEvent.press(screen.getByRole('tab', { name: 'Surah' }));
  await act(async () => jest.runOnlyPendingTimers());
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 30, animated: false });
  jest.useRealTimers();
});

it('mounts the surah list on the tab’s first focus, not before', async () => {
  (useIsFocused as jest.Mock).mockReturnValue(false);
  const { rerender } = await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Read the Quran')).toBeTruthy();
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  (useIsFocused as jest.Mock).mockReturnValue(true);
  await rerender(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
});
