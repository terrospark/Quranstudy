import { quranText } from '../../src/ui/QuranText';
import { localDate } from '../../src/api/dates';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// The Read tab keeps the shared design on iPhone; this covers its dormant SwiftUI version directly.
import { ReadSwift as Read } from '../../src/screens/read/ReadSwift';
import { useDailyPortionHistory } from '../../src/api/family';
import { useVerseByKey } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useJuzs, useMe, useDailyPortion } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import type { Chapter, ReadingStats } from '../../src/api/types';
import { copy } from '../../src/copy';
import { DEFAULT_STUDY, useStudyPrefs } from '../../src/features/settings/studyPrefs';
import { useReaderPosition } from '../../src/state/readerPosition';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() }, useIsFocused: () => true }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({ useDailyPortionHistory: jest.fn() }));
jest.mock('../../src/api/hifz', () => ({ useVerseByKey: jest.fn() }));
jest.mock('../../src/api/reading', () => ({
  ...jest.requireActual('../../src/api/reading'),
  useReadingStats: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

const chapter = (id: number, nameSimple: string, versesCount: number, place = 'makkah'): Chapter => ({
  id, nameSimple, nameArabic: 'عربي', translatedName: `The ${nameSimple}`, versesCount, revelationPlace: place, firstPage: id, bismillahPre: false,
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
  mockWidth = 390;
  useReaderPosition.setState({ lastReaderPath: null });
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1', displayName: 'Aisha' }] } });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(query(chapters));
  (useJuzs as jest.Mock).mockReturnValue(query([
    { number: 1, verseMapping: { 1: '1-7', 2: '1-141' } },
    { number: 2, verseMapping: { 2: '142-252' } },
    { number: 3, verseMapping: { 2: '253-286', 3: '1-92' } },
  ]));
  (useDailyPortion as jest.Mock).mockReturnValue(query({ streak: { current: 5, longest: 9, graceAvailable: true, graceUsedOn: null } }));
  (useDailyPortionHistory as jest.Mock).mockReturnValue(query(['done', 'done', 'grace', 'missed', 'done', 'done', 'missed'].map((status, i) => ({ date: `2026-11-0${i + 3}`, status }))));
  (useReadingStats as jest.Mock).mockReturnValue(query(stats));
  (useVerseByKey as jest.Mock).mockImplementation((key: string) =>
    query(key === '1:1' ? { verseKey: '1:1', textUthmani: 'بِسْمِ اللَّهِ', pageNumber: 1 } : undefined),
  );
});

type Mod = { $type: string; params: unknown[] };

describe('Read home in SwiftUI', () => {
  it('is titled Surahs and shows a compact khatmah strand by default', async () => {
    await render(ui);
    expect(within(screen.getByTestId('khatmah-card')).getByTestId('khatmah-beads')).toBeTruthy();
    expect(screen.queryByText(copy.khatmahEstimate)).toBeNull();
  });

  it('shows the khatmah details when turned on in Customise', async () => {
    useStudyPrefs.setState({ ...DEFAULT_STUDY, khatmahDetails: true });
    await render(ui);
    expect(screen.getByTestId('read-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: [copy.readTitle] })]));
    expect(screen.getByTestId('khatmah-card')).toBeTruthy();
    expect(screen.getByText(copy.khatmahTitle)).toBeTruthy();
    expect(screen.getByText('748')).toBeTruthy();
    expect(screen.getByText('16h 30m')).toBeTruthy();
    expect(screen.getAllByText('12%').length).toBeGreaterThan(0);
    expect(screen.getByText(copy.khatmahEstimate)).toBeTruthy();
    expect(screen.queryAllByLabelText(/, (done|today|missed|rest)$/)).toHaveLength(0);
    useStudyPrefs.setState({ ...DEFAULT_STUDY });
  });

  it('shows 0 ayat read when no verses have been read yet', async () => {
    useStudyPrefs.setState({ ...DEFAULT_STUDY, khatmahDetails: true });
    (useReadingStats as jest.Mock).mockReturnValue(query({ ...stats, ayatRead: 0, points: null }));
    await render(ui);
    expect(within(screen.getByTestId('khatmah-card')).getByLabelText(`${copy.statAyat}: 0`)).toBeTruthy();
    useStudyPrefs.setState({ ...DEFAULT_STUDY });
  });

  it('continue cards open the reader at the next verse, most recent first', async () => {
    await render(ui);
    expect(screen.getByTestId('continue-card')).toBeTruthy();
    expect(screen.queryByText(/Recent pages/)).toBeNull();
    const cards = screen.getAllByRole('button', { name: /Al-Baqarah/ });
    await fireEvent.press(cards[0]!);
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
  });

  it('recent pills are hidden without reading history', async () => {
    (useReadingStats as jest.Mock).mockReturnValue(query({ ...stats, chapters: [] }));
    await render(ui);
    expect(screen.queryByTestId('continue-card')).toBeNull();
  });

  it('surah rows show grouped metadata and preserve existing reader paths', async () => {
    await render(ui);
    expect(screen.getByTestId('surah-group-1')).toBeTruthy();
    // Surahs you have read show your place; untouched ones keep their descriptor.
    expect(screen.getByText(copy.completedVerses(7))).toBeTruthy();
    expect(screen.getAllByText(copy.continueFromVerse(3)).length).toBeGreaterThan(0);
    expect(screen.getByText('The Ali Imran · 200 ayat · Madinah')).toBeTruthy();
    expect(screen.getAllByTestId('surah-number').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('surah-progress')).toHaveLength(2);
    expect(screen.getByTestId('juz-progress-1')).toHaveTextContent('1 of 2 read');
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
    await fireEvent.press(screen.getByRole('button', { name: /^1\. Al-Fatihah/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/1');
  });

  it('the pill switches to juz starts with Arabic previews and exact reader paths', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('radio', { name: "Juz'" }));
    expect(screen.getByText("Juz' 1")).toBeTruthy();
    expect(screen.getByText(/Al-Fatihah عربي · 1:1/)).toBeTruthy();
    expect(screen.getAllByText(quranText('بِسْمِ اللَّهِ'), { includeHiddenElements: true })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: /^Juz' 1 starts at/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/1?verse=1');
  });

  it('the bookmark button is disabled without a saved place and opens it when there is one', async () => {
    await render(ui);
    const off = screen.getByRole('button', { name: copy.savedPlace });
    expect(off.props.accessibilityState.disabled).toBe(true);
    await screen.unmount();
    useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=7' });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: copy.savedPlace }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=7');
    // Search is left out of the MVP.
    expect(screen.queryByRole('button', { name: copy.search })).toBeNull();
  });

  it('shows the khatmah card on a phone and on a tablet', async () => {
    for (const width of [393, 1194]) {
      mockWidth = width;
      await render(ui);
      expect(screen.getByTestId('khatmah-card')).toBeTruthy();
      await screen.unmount();
    }
  });

  it('shows no khatmah card before the reading stats arrive', async () => {
    (useReadingStats as jest.Mock).mockReturnValue(query(undefined));
    await render(ui);
    expect(screen.queryByTestId('khatmah-card')).toBeNull();
  });

  it('hides the stats when the Learner turned streaks and stats off', async () => {
    mockWidth = 393;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useThemeSettings } = require('../../src/theme/settings');
    useThemeSettings.setState({ showStats: false });
    try {
      await render(ui);
      expect(screen.queryByTestId('khatmah-card')).toBeNull();
    } finally {
      useThemeSettings.setState({ showStats: true });
    }
  });

  it('narrows the surah list from the inline Find a surah field', async () => {
    await render(ui);
    await fireEvent.changeText(screen.getByTestId('read-find-surah-swift'), '3');
    expect(screen.getByRole('button', { name: /^3\. Ali Imran/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^1\. Al-Fatihah/ })).toBeNull();
    await fireEvent.changeText(screen.getByTestId('read-find-surah-swift'), 'zzz');
    expect(screen.getByText('No surah matches.')).toBeTruthy();
  });

  it("says why the list goes from Juz' 1 to Juz' 3, but not while searching", async () => {
    await render(ui);
    expect(screen.getByText("No surah starts in Juz' 2. It is all within Al-Baqarah.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('read-find-surah-swift'), '3');
    expect(screen.queryByText(/No surah starts in/)).toBeNull();
  });
});
