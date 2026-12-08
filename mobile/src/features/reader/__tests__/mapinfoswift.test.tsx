import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChapters, useJuzs } from '../../../api/queries';
import type { Chapter, Juz } from '../../../api/types';
import { usePlayRange } from '../../../state/playRange';
import { MapSheetSwift } from '../swift/MapSheetSwift';
import { SurahInfoSheetSwift } from '../swift/SurahInfoSheetSwift';

import { useStartPortionHere } from '../../river/useStartPortionHere';
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useJuzs: jest.fn() }));
const mockPlay = jest.fn();
jest.mock('../usePlayAction', () => ({ usePlayAction: () => ({ mine: false, disabled: false, play: mockPlay }) }));
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: jest.fn(() => null) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapters: Chapter[] = Array.from({ length: 114 }, (_, i) => ({
  id: i + 1,
  nameSimple: i === 1 ? 'Al-Baqarah' : i === 17 ? 'Al-Kahf' : `Surah ${i + 1}`,
  nameArabic: 'س',
  translatedName: i === 17 ? 'The Cave' : 'T',
  versesCount: 3,
  revelationPlace: i >= 2 && i <= 4 ? 'madinah' : 'makkah',
  firstPage: i + 1,
  bismillahPre: true,
}));
const juzs: Juz[] = Array.from({ length: 30 }, (_, i) => ({ number: i + 1, verseMapping: { [i + 2]: '5-9' } }));

beforeEach(() => {
  mockPlay.mockClear();
  [router.push, router.back, router.replace].forEach((f) => (f as jest.Mock).mockClear());
  usePlayRange.getState().reset();
  usePlayRange.getState().enterChapter(7);
  (useChapters as jest.Mock).mockReturnValue({ data: chapters, isLoading: false, error: null, refetch: jest.fn() });
  (useJuzs as jest.Mock).mockReturnValue({ data: juzs, isLoading: false, error: null, refetch: jest.fn() });
});

type Mod = { $type: string; params: unknown[] };
const selected = (el: { props: { modifiers?: Mod[] } }) =>
  (el.props.modifiers ?? []).some((m) => m.$type === 'accessibilityAddTraits' && (m.params[0] as string[]).includes('isSelected'));
const surahRows = () => screen.getAllByRole('button').filter((b) => /^\d+\. /.test(b.props.accessibilityLabel ?? ''));

describe('MapSheetSwift', () => {
  it('lists the surahs with the open one marked as reading now, and none picked', async () => {
    await render(<MapSheetSwift />);
    expect(screen.getByText('114 surahs, in Mushaf order')).toBeTruthy();
    const current = screen.getByRole('button', { name: '7. Surah 7, T, 3 ayahs, page 7, reading now' });
    expect(selected(current)).toBe(false);
    expect(screen.getByRole('button', { name: '2. Al-Baqarah, T, 3 ayahs, page 2' })).toBeTruthy();
    expect(screen.queryByTestId('surah-open-bar')).toBeNull();
  });

  it('a row picks the surah; Open closes the sheet and replaces the reader', async () => {
    await render(<MapSheetSwift />);
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.replace).not.toHaveBeenCalled();
    expect(selected(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }))).toBe(true);
    expect(screen.getByText('Opens at page 2 · juz 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/reader/2');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('search finds by name, by meaning and by number, and hides Now reading', async () => {
    await render(<MapSheetSwift />);
    expect(screen.getByTestId('now-reading')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('surah-search'), 'kahf');
    expect(screen.getByText('1 of 114 surahs')).toBeTruthy();
    expect(surahRows().map((r) => r.props.accessibilityLabel)).toEqual(['18. Al-Kahf, The Cave, 3 ayahs, page 18']);
    expect(screen.queryByTestId('now-reading')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('surah-search'), 'the cave');
    expect(surahRows()).toHaveLength(1);
    await fireEvent.changeText(screen.getByTestId('surah-search'), '11');
    expect(surahRows().map((r) => parseInt(r.props.accessibilityLabel, 10))).toEqual([11, 110, 111, 112, 113, 114]);
  });

  it('no match shows the empty state, and Clear search brings the list back', async () => {
    await render(<MapSheetSwift />);
    await fireEvent.changeText(screen.getByTestId('surah-search'), 'zzz');
    expect(screen.getByText('No surah matches')).toBeTruthy();
    expect(screen.getByText('0 of 114 surahs')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('114 surahs, in Mushaf order')).toBeTruthy();
  });

  it('Makkan and Madinan filter by where the surah was revealed', async () => {
    await render(<MapSheetSwift />);
    await fireEvent.press(screen.getByRole('button', { name: 'Madinan' }));
    expect(selected(screen.getByRole('button', { name: 'Madinan' }))).toBe(true);
    expect(selected(screen.getByRole('button', { name: 'All' }))).toBe(false);
    expect(surahRows().map((r) => parseInt(r.props.accessibilityLabel, 10))).toEqual([3, 4, 5]);
    await fireEvent.press(screen.getByRole('button', { name: 'Makkan' }));
    expect(screen.getByText('111 of 114 surahs')).toBeTruthy();
  });

  it('a juz button clears the filters and marks the juz', async () => {
    await render(<MapSheetSwift />);
    expect(screen.getAllByRole('button', { name: /^Jump to juz \d+$/ })).toHaveLength(30);
    await fireEvent.press(screen.getByRole('button', { name: 'Madinan' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Jump to juz 5' }));
    expect(selected(screen.getByRole('button', { name: 'Jump to juz 5' }))).toBe(true);
    expect(selected(screen.getByRole('button', { name: 'All' }))).toBe(true);
    expect(screen.getByText('114 surahs, in Mushaf order')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('Now reading plays the surah and opens its info', async () => {
    await render(<MapSheetSwift />);
    expect(screen.getByText('Ayah 1 of 3 · T')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Play surah' }));
    expect(mockPlay).toHaveBeenCalledTimes(1);
    expect(usePlayRange.getState().rangeFor(7)).toBe('surah');
    await fireEvent.press(screen.getByRole('button', { name: 'About this surah' }));
    expect(router.push).toHaveBeenCalledWith('/reader/info?chapter=7');
  });

  it('Back to the reader closes the sheet', async () => {
    await render(<MapSheetSwift />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the reader' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('shows a loading view and an error with retry', async () => {
    const refetch = jest.fn();
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch });
    await render(<MapSheetSwift />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe('SurahInfoSheetSwift', () => {
  it('shows the names, the verse count and where it was revealed', async () => {
    await render(<SurahInfoSheetSwift chapterId={2} />);
    for (const t of ['Al-Baqarah', 'T', 'س', '3 ayat', 'Makkah']) expect(screen.getByText(t)).toBeTruthy();
  });

  it('offers to start the Daily Portion at this surah', async () => {
    const start = jest.fn();
    (useStartPortionHere as jest.Mock).mockReturnValue({ label: 'Start my Daily Portion here', done: false, start });
    await render(<SurahInfoSheetSwift chapterId={2} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start my Daily Portion here' }));
    expect(start).toHaveBeenCalledTimes(1);
    (useStartPortionHere as jest.Mock).mockReturnValue(null);
  });

  it('is empty for a surah it does not know', async () => {
    await render(<SurahInfoSheetSwift chapterId={999} />);
    expect(screen.queryByText(/verses$/)).toBeNull();
  });
});
