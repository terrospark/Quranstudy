import { localDate } from '../../src/api/dates';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Read from '../../app/(tabs)/read';
import { useWirdHistory } from '../../src/api/family';
import { useActiveLearnerId, useChapters, useJuzs, useMe, useWird } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import type { Chapter, ReadingStats } from '../../src/api/types';
import { copy } from '../../src/copy';
import { useReaderPosition } from '../../src/state/readerPosition';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() }, useIsFocused: () => true }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  useWird: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({ useWirdHistory: jest.fn() }));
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
  mockWidth = 390;
  useReaderPosition.setState({ lastReaderPath: null });
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1', displayName: 'Aisha' }] } });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(query(chapters));
  (useJuzs as jest.Mock).mockReturnValue(query([{ number: 1, verseMapping: { 1: '1-7', 2: '1-141' } }]));
  (useWird as jest.Mock).mockReturnValue(query({ streak: { current: 5, longest: 9, graceAvailable: true, graceUsedOn: null } }));
  (useWirdHistory as jest.Mock).mockReturnValue(query(['done', 'done', 'grace', 'missed', 'done', 'done', 'missed'].map((status, i) => ({ date: `2026-11-0${i + 3}`, status }))));
  (useReadingStats as jest.Mock).mockReturnValue(query(stats));
});

type Mod = { $type: string; params: unknown[] };

describe('Read home in SwiftUI', () => {
  it('is titled The Holy Qur’an and shows the stats strip', async () => {
    await render(ui);
    expect(screen.getByTestId('read-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: [copy.readTitle] })]));
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('894.7k')).toBeTruthy();
    expect(screen.getByText('16h 30m')).toBeTruthy();
    expect(screen.getByText('12%')).toBeTruthy();
    expect(screen.getAllByLabelText(/, (done|today|missed|rest)$/)).toHaveLength(7);
  });

  it('shows — for points when the server could not count them', async () => {
    (useReadingStats as jest.Mock).mockReturnValue(query({ ...stats, points: null }));
    await render(ui);
    expect(screen.getByText(copy.noPoints)).toBeTruthy();
  });

  it('continue cards open the reader at the next verse, most recent first', async () => {
    await render(ui);
    const cards = screen.getAllByRole('button', { name: /Verse \d+ · / });
    expect(cards[0]!.props.accessibilityLabel).toBe('Al-Baqarah, Verse 3 · Today');
    await fireEvent.press(cards[0]!);
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
  });

  it('the faint verse number is clipped to its Continue card, and the rings are scaled to 40 pt', async () => {
    await render(ui);
    const frame = screen.getAllByTestId('continue-card-frame')[0]!;
    expect(((frame.props.modifiers ?? []) as Mod[]).find((m) => m.$type === 'clipShape')!.params).toEqual(['roundedRectangle', 24]);
    const ring = screen.getByRole('progressbar', { name: 'Al-Fatihah, 100 percent' });
    expect(((ring.props.modifiers ?? []) as Mod[]).find((m) => m.$type === 'frame')!.params[0]).toEqual({ width: 40, height: 40 });
  });

  it('surah rows show the Sand subtitles, rings and reader paths', async () => {
    await render(ui);
    expect(screen.getByText('Completed · 7 verses')).toBeTruthy();
    expect(screen.getByText('Continue from Verse 3')).toBeTruthy();
    expect(screen.getByText('200 verses · Madinah')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Al-Fatihah, 100 percent' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Ali Imran, 0 percent' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
    await fireEvent.press(screen.getByRole('button', { name: /^1\. Al-Fatihah/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/1');
  });

  it('the pill switches to the juz list', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('radio', { name: 'Juz' }));
    expect(screen.getByText('Juz 1')).toBeTruthy();
    expect(screen.getByText('Starts at 1:1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Juz 1/ }));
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
    await fireEvent.press(screen.getByRole('button', { name: copy.search }));
    expect(router.navigate).toHaveBeenCalledWith('/search');
  });

  it('on a tablet the strip is one row, not a horizontal scroll', async () => {
    mockWidth = 1194;
    await render(ui);
    expect(screen.queryByTestId('stats-scroll')).toBeNull();
    expect(screen.getByTestId('stats-row')).toBeTruthy();
  });
});
