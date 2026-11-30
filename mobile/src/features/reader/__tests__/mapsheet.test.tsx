import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChapters, useJuzs } from '../../../api/queries';
import type { Chapter, Juz } from '../../../api/types';
import { usePlayRange } from '../../../state/playRange';
import { MapSheet } from '../MapSheet';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useJuzs: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapters: Chapter[] = Array.from({ length: 114 }, (_, i) => ({
  id: i + 1,
  nameSimple: i === 1 ? 'Al-Baqarah' : `Surah ${i + 1}`,
  nameArabic: 'س',
  translatedName: 'T',
  versesCount: 3,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: true,
}));
const juzs: Juz[] = Array.from({ length: 30 }, (_, i) => ({ number: i + 1, verseMapping: { [i + 2]: '5-9' } }));

beforeEach(() => {
  [router.push, router.back, router.replace].forEach((f) => (f as jest.Mock).mockClear());
  usePlayRange.getState().reset();
  usePlayRange.getState().enterChapter(7);
  (useChapters as jest.Mock).mockReturnValue({ data: chapters, isLoading: false, error: null, refetch: jest.fn() });
  (useJuzs as jest.Mock).mockReturnValue({ data: juzs, isLoading: false, error: null, refetch: jest.fn() });
});

describe('MapSheet', () => {
  it('lists the 114 surahs, with the open one marked, and switches to the 30 juz', async () => {
    await render(<MapSheet />);
    const rows = screen.getAllByRole('button').filter((b) => /^\d+\. /.test(b.props.accessibilityLabel ?? ''));
    expect(rows).toHaveLength(114);
    expect(rows[6].props.accessibilityState).toMatchObject({ selected: true });
    expect(rows[0].props.accessibilityState).toMatchObject({ selected: false });
    await fireEvent.press(screen.getByRole('radio', { name: 'Juz' }));
    expect(screen.getAllByText(/^Juz \d+$/)).toHaveLength(30);
  });

  it('a surah row closes the sheet and replaces the reader', async () => {
    await render(<MapSheet />);
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/reader/2');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('a juz row replaces the reader at the juz’s first ayah', async () => {
    await render(<MapSheet />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Juz' }));
    await fireEvent.press(screen.getByText('Juz 3'));
    expect(router.replace).toHaveBeenCalledWith('/reader/4?verse=5');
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
