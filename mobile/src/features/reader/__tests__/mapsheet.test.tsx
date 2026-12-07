import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChapters, useJuzs } from '../../../api/queries';
import type { Chapter, Juz } from '../../../api/types';
import { usePlayRange } from '../../../state/playRange';
import { MapSheet } from '../MapSheet';
import { filterSurahs, juzOfSurah, juzTarget } from '../surahChooser';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useJuzs: jest.fn() }));
const mockPlay = jest.fn();
jest.mock('../usePlayAction', () => ({ usePlayAction: () => ({ mine: false, disabled: false, play: mockPlay }) }));
jest.mock('../../../ui/swift/available', () => ({ swiftUIScreens: () => false }));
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

const surahRows = () => screen.getAllByRole('button').filter((b) => /^\d+\. /.test(b.props.accessibilityLabel ?? ''));
const isSelected = (el: { props: { accessibilityState?: { selected?: boolean } } }) => el.props.accessibilityState?.selected === true;

describe('MapSheet', () => {
  it('lists the surahs with the open one marked as reading now, and none picked', async () => {
    await render(<MapSheet />);
    expect(screen.getByText('114 surahs, in Mushaf order')).toBeTruthy();
    const current = screen.getByRole('button', { name: '7. Surah 7, T, 3 ayahs, page 7, reading now' });
    expect(isSelected(current)).toBe(false);
    expect(screen.getByRole('button', { name: '2. Al-Baqarah, T, 3 ayahs, page 2' })).toBeTruthy();
    expect(screen.queryByTestId('surah-open-bar')).toBeNull();
  });

  it('a row picks the surah; Open closes the sheet and replaces the reader', async () => {
    await render(<MapSheet />);
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.replace).not.toHaveBeenCalled();
    expect(isSelected(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }))).toBe(true);
    expect(screen.getByText('Opens at page 2 · juz 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/reader/2');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('search finds by name, by meaning and by number, and hides Now reading', async () => {
    await render(<MapSheet />);
    expect(screen.getByTestId('now-reading')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search surahs by name, meaning or number'), 'kahf');
    expect(screen.getByText('1 of 114 surahs')).toBeTruthy();
    expect(surahRows().map((r) => r.props.accessibilityLabel)).toEqual(['18. Al-Kahf, The Cave, 3 ayahs, page 18']);
    expect(screen.queryByTestId('now-reading')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search surahs by name, meaning or number'), 'the cave');
    expect(surahRows()).toHaveLength(1);
    await fireEvent.changeText(screen.getByLabelText('Search surahs by name, meaning or number'), '11');
    expect(surahRows().map((r) => parseInt(r.props.accessibilityLabel, 10))).toEqual([11, 110, 111, 112, 113, 114]);
  });

  it('no match shows the empty state, and Clear search brings the list back', async () => {
    await render(<MapSheet />);
    await fireEvent.changeText(screen.getByLabelText('Search surahs by name, meaning or number'), 'zzz');
    expect(screen.getByText('No surah matches')).toBeTruthy();
    expect(screen.getByText('0 of 114 surahs')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('114 surahs, in Mushaf order')).toBeTruthy();
  });

  it('Makkan and Madinan filter by where the surah was revealed', async () => {
    await render(<MapSheet />);
    await fireEvent.press(screen.getByRole('button', { name: 'Madinan' }));
    expect(isSelected(screen.getByRole('button', { name: 'Madinan' }))).toBe(true);
    expect(isSelected(screen.getByRole('button', { name: 'All' }))).toBe(false);
    expect(surahRows().map((r) => parseInt(r.props.accessibilityLabel, 10))).toEqual([3, 4, 5]);
    await fireEvent.press(screen.getByRole('button', { name: 'Makkan' }));
    expect(screen.getByText('111 of 114 surahs')).toBeTruthy();
  });

  it('a juz button clears the filters and marks the juz', async () => {
    await render(<MapSheet />);
    expect(screen.getAllByRole('button', { name: /^Jump to juz \d+$/ })).toHaveLength(30);
    await fireEvent.press(screen.getByRole('button', { name: 'Madinan' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Jump to juz 5' }));
    expect(isSelected(screen.getByRole('button', { name: 'Jump to juz 5' }))).toBe(true);
    expect(isSelected(screen.getByRole('button', { name: 'All' }))).toBe(true);
    expect(screen.getByText('114 surahs, in Mushaf order')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('Now reading plays the surah and opens its info', async () => {
    await render(<MapSheet />);
    expect(screen.getByText('Ayah 1 of 3 · T')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Play surah' }));
    expect(mockPlay).toHaveBeenCalledTimes(1);
    expect(usePlayRange.getState().rangeFor(7)).toBe('surah');
    await fireEvent.press(screen.getByRole('button', { name: 'About this surah' }));
    expect(router.push).toHaveBeenCalledWith('/reader/info?chapter=7');
  });

  it('Back to the reader closes the sheet', async () => {
    await render(<MapSheet />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the reader' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('displays saved bookmarks with one-tap jump and removal', async () => {
    const { useBookmarks } = require('../../../state/bookmarks');
    useBookmarks.getState().clear();
    useBookmarks.getState().toggleBookmark(2, 255, 42);
    await render(<MapSheet />);
    expect(screen.getByTestId('saved-bookmarks-section')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Saved bookmark Al-Baqarah · Ayah 255' }));
    expect(router.replace).toHaveBeenCalledWith('/reader/2?page=42&verse=255');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove bookmark 2:255' }));
    expect(useBookmarks.getState().items).toHaveLength(0);
  });
});

describe('surah chooser rules', () => {
  it('a juz jumps to the first surah that begins at or after its start', () => {
    expect(juzTarget(juzs, 5)).toBe(7);
    expect(juzTarget([{ number: 1, verseMapping: { 1: '1-7', 2: '1-141' } }], 1)).toBe(1);
    expect(juzTarget(juzs, 31)).toBeNull();
  });

  it('names the juz a surah opens in', () => {
    expect(juzOfSurah(juzs, 1)).toBe(1);
    expect(juzOfSurah(juzs, 7)).toBe(5);
  });

  it('filters by number prefix, name or meaning, and by place', () => {
    expect(filterSurahs(chapters, 'al kahf', 'all').map((c) => c.id)).toEqual([18]);
    expect(filterSurahs(chapters, '18', 'all').map((c) => c.id)).toEqual([18]);
    expect(filterSurahs(chapters, '', 'madinah').map((c) => c.id)).toEqual([3, 4, 5]);
    expect(filterSurahs(chapters, 'kahf', 'madinah')).toEqual([]);
  });
});
