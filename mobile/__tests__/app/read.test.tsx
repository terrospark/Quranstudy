import { quranText } from '../../src/ui/QuranText';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { copy } from '../../src/copy';
import { DEFAULT_STUDY, useStudyPrefs } from '../../src/features/settings/studyPrefs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Read from '../../app/(tabs)/read';
import { router, useIsFocused } from 'expo-router';
import { useActiveLearnerId, useChapters, useJuzs, useMe, useDailyPortion } from '../../src/api/queries';
import { useDailyPortionHistory } from '../../src/api/family';
import { useReadingStats } from '../../src/api/reading';
import { localDate } from '../../src/api/dates';
import { useVerseByKey } from '../../src/api/hifz';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useIsFocused: jest.fn(() => true) }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({ useDailyPortionHistory: jest.fn() }));
jest.mock('../../src/api/reading', () => ({
  ...jest.requireActual('../../src/api/reading'),
  useReadingStats: jest.fn(),
}));
jest.mock('../../src/api/hifz', () => ({ useVerseByKey: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };

beforeEach(() => {
  jest.clearAllMocks();
  (useIsFocused as jest.Mock).mockReturnValue(true);
  (useMe as jest.Mock).mockReturnValue({ data: undefined });
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  (useChapters as jest.Mock).mockReturnValue({
    data: [
      { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', translatedName: 'The Opening', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false },
      { id: 2, nameSimple: 'Al-Baqarah', nameArabic: 'البقرة', translatedName: 'The Cow', versesCount: 286, revelationPlace: 'madinah', firstPage: 2, bismillahPre: false },
      { id: 3, nameSimple: 'Ali-Imran', nameArabic: 'آل عمران', translatedName: 'Family of Imran', versesCount: 200, revelationPlace: 'madinah', firstPage: 50, bismillahPre: false },
    ],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
  (useJuzs as jest.Mock).mockReturnValue({
    data: [
      { number: 1, verseMapping: { 1: '1-7', 2: '1-141' } },
      { number: 2, verseMapping: { 2: '142-252' } },
      { number: 3, verseMapping: { 2: '253-286', 3: '1-92' } },
    ],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
  (useDailyPortion as jest.Mock).mockReturnValue({ data: { streak: { current: 2 } } });
  (useDailyPortionHistory as jest.Mock).mockReturnValue({ data: [] });
  (useReadingStats as jest.Mock).mockReturnValue({ data: undefined });
  (useVerseByKey as jest.Mock).mockImplementation((key: string) => ({
    data: key === '1:1' ? { verseKey: '1:1', textUthmani: 'بِسْمِ اللَّهِ', pageNumber: 1 } : undefined,
  }));
});

it('switches between grouped surahs and juz starts', async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('tab', { name: 'Surahs' })).toBeTruthy();
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
  expect(screen.getByTestId('surah-group-1')).toBeTruthy();
  expect(screen.getByText('Ali-Imran')).toBeTruthy();
  expect(screen.queryByTestId('continue-card')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: "Juz' 1, collapse" }));
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: "Juz'" }));
  expect(screen.getByText("Juz' 1", { exact: true })).toBeTruthy();
  expect(screen.getByText("Juz' 1 start")).toBeTruthy();
  // The opening ayah is Quran, so it is never drawn in the font of the surah names.
  expect(StyleSheet.flatten(screen.getByText(quranText('بِسْمِ اللَّهِ')).props.style).fontFamily).toBe('UthmanicHafs');
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Juz' 1 starts at/ }));
  expect(router.push).toHaveBeenCalledWith('/reader/1?verse=1');
  await fireEvent.press(screen.getByRole('tab', { name: 'Surahs' }));
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
});

it('draws each surah as the prototype: a number medallion, the name, and the Arabic name in Amiri', async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  const squares = screen.getAllByTestId('surah-number');
  expect(squares.length).toBeGreaterThan(0);
  const square = StyleSheet.flatten(squares[0].props.style);
  expect(square).toMatchObject({ width: 44, height: 44, borderRadius: 22 });
  expect(screen.queryByTestId('surah-progress')).toBeNull();
  const arabic = screen.getAllByText('الفاتحة')[0];
  expect(StyleSheet.flatten(arabic.props.style)).toMatchObject({ fontFamily: 'AmiriQuran', fontSize: 22 });
});

it('shows real recent reads and opens the saved reading position', async () => {
  (useReadingStats as jest.Mock).mockReturnValue({
    data: {
      chapters: [{ chapter: 2, read: 3, lastVerse: 3, lastDate: localDate() }],
      ayatRead: 3,
      points: 0,
      seconds: 0,
    },
  });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  // As the prototype draws it: one filled card for the latest read, with its Arabic name.
  expect(screen.getByTestId('continue-card')).toBeTruthy();
  expect(within(screen.getByTestId('continue-card')).getByText(copy.continueFromVerse(4))).toBeTruthy();
  expect(within(screen.getByTestId('continue-card')).getByText('البقرة')).toBeTruthy();
  expect(screen.queryByText(/Recent pages/)).toBeNull();
  expect(screen.queryByTestId('recent-page-pill')).toBeNull();
  const card = screen.getByRole('button', { name: `${copy.continueFromVerse(4)}, Al-Baqarah` });
  expect(StyleSheet.flatten(card.props.style)).toMatchObject({ borderRadius: 24 });
  expect(screen.getByTestId('hero-backdrop', { includeHiddenElements: true })).toBeTruthy();
  await fireEvent.press(card);
  expect(router.push).toHaveBeenCalledWith('/reader/2?verse=4');
});

it('shows a compact khatmah card by default: a strand of 30 juz beads, no tiles', async () => {
  (useReadingStats as jest.Mock).mockReturnValue({
    data: { chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-01' }], ayatRead: 748, points: 0, seconds: 60 },
  });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  const card = within(screen.getByTestId('khatmah-card'));
  expect(card.getByRole('header', { name: copy.khatmahTitle })).toBeTruthy();
  expect(card.getByTestId('khatmah-beads')).toBeTruthy();
  expect(card.queryByLabelText(`${copy.statAyat}: 748`)).toBeNull();
  expect(card.queryByText(copy.khatmahEstimate)).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('khatmah-card').props.style)).toMatchObject({ borderRadius: 24 });
});

it.each([
  ['ring', 'khatmah-ring-svg'],
  ['line', 'khatmah-line'],
] as const)('draws the khatmah as a %s when chosen in Customise', async (khatmahStyle, testID) => {
  useStudyPrefs.setState({ ...DEFAULT_STUDY, khatmahStyle });
  (useReadingStats as jest.Mock).mockReturnValue({
    data: { chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-01' }], ayatRead: 748, points: 0, seconds: 60 },
  });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(within(screen.getByTestId('khatmah-card')).getByTestId(testID)).toBeTruthy();
  expect(screen.queryByTestId('khatmah-beads')).toBeNull();
  useStudyPrefs.setState({ ...DEFAULT_STUDY });
});

it('shows the full khatmah details when turned on in Customise, from real reading only', async () => {
  useStudyPrefs.setState({ ...DEFAULT_STUDY, khatmahStyle: 'ring', khatmahDetails: true });
  (useReadingStats as jest.Mock).mockReturnValue({
    data: {
      chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-01' }],
      ayatRead: 748,
      points: 0,
      seconds: 16 * 3600 + 30 * 60,
    },
  });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  const card = within(screen.getByTestId('khatmah-card'));
  expect(card.getByRole('header', { name: copy.khatmahTitle })).toBeTruthy();
  expect(card.getByLabelText(`${copy.statAyat}: 748`)).toBeTruthy();
  expect(card.getByLabelText(`${copy.statTime}: 16h 30m`)).toBeTruthy();
  expect(card.getByLabelText(`${copy.statCompleted}: 12%`)).toBeTruthy();
  expect(card.getByText(copy.khatmahEstimate)).toBeTruthy();
  expect(card.getByTestId('khatmah-ring-svg')).toBeTruthy();
  // Streak and the week live on Today now.
  expect(screen.queryAllByLabelText(/, (done|today|missed|rest)$/)).toHaveLength(0);
  useStudyPrefs.setState({ ...DEFAULT_STUDY });
});

it('shows no khatmah card and no zeros before the reading stats arrive', async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.queryByTestId('khatmah-card')).toBeNull();
});

it('mounts the surah list on the tab’s first focus, not before', async () => {
  (useIsFocused as jest.Mock).mockReturnValue(false);
  const { rerender } = await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('tab', { name: 'Surahs' })).toBeTruthy();
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  (useIsFocused as jest.Mock).mockReturnValue(true);
  await rerender(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText('Al-Fatihah')).toBeTruthy();
});

it('rings each surah with its progress, counts finished surahs per juz, and resumes where you left off', async () => {
  (useReadingStats as jest.Mock).mockReturnValue({
    data: {
      ayatRead: 10,
      points: 0,
      seconds: 0,
      chapters: [
        { chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-01' },
        { chapter: 2, read: 3, lastVerse: 3, lastDate: '2026-11-02' },
      ],
    },
  });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getAllByTestId('surah-progress')).toHaveLength(2);
  expect(screen.getByTestId('juz-progress-1')).toHaveTextContent('1 of 2 read');
  expect(screen.queryByTestId('juz-progress-3')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
  expect(router.push).toHaveBeenCalledWith('/reader/2?verse=4');
});

it('opens on the tab chosen in Customise and can hide Arabic surah names', async () => {
  useStudyPrefs.setState({ ...DEFAULT_STUDY, readTab: 'juz' });
  const { unmount } = await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText(copy.readJuzStart(1))).toBeTruthy();
  await unmount();
  useStudyPrefs.setState({ ...DEFAULT_STUDY, arabicNames: false });
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(within(screen.getByTestId('surah-group-1')).queryByText('الفاتحة')).toBeNull();
  useStudyPrefs.setState({ ...DEFAULT_STUDY });
});

it('narrows the surah list from the inline Find a surah field', async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  const field = screen.getByLabelText('Find a surah');
  await fireEvent.changeText(field, 'cow');
  expect(screen.getByText('Al-Baqarah')).toBeTruthy();
  expect(screen.queryByText('Al-Fatihah')).toBeNull();
  expect(screen.queryByText('Ali-Imran')).toBeNull();
  await fireEvent.changeText(field, 'zzz');
  expect(screen.getByText('No surah matches.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Clear the search' }));
  expect(screen.getByText('Ali-Imran')).toBeTruthy();
});

it("says why the list goes from Juz' 1 to Juz' 3, but not while searching", async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <Read />
    </SafeAreaProvider>,
  );
  expect(screen.getByText("No surah starts in Juz' 2. It is all within Al-Baqarah.")).toBeTruthy();
  expect(screen.queryByTestId('juz-note-1')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('read-find-surah'), 'imran');
  expect(screen.queryByTestId('juz-note-2')).toBeNull();
});
