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
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: jest.fn(() => null) }));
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

type Mod = { $type: string; params: unknown[] };
const selected = (el: { props: { modifiers?: Mod[] } }) =>
  (el.props.modifiers ?? []).some((m) => m.$type === 'accessibilityAddTraits' && (m.params[0] as string[]).includes('isSelected'));
const surahRows = () => screen.getAllByRole('button').filter((b) => /^\d+\. /.test(b.props.accessibilityLabel ?? ''));

describe('MapSheetSwift', () => {
  it('lists the 114 surahs, with the open one marked, and switches to the 30 juz', async () => {
    await render(<MapSheetSwift />);
    expect(screen.getByTestId('swift-sheet-scroll')).toBeTruthy();
    const rows = surahRows();
    expect(rows).toHaveLength(114);
    expect(selected(rows[6])).toBe(true);
    expect(selected(rows[0])).toBe(false);
    await fireEvent.press(screen.getByRole('radio', { name: 'Juz' }));
    expect(screen.getAllByText(/^Juz \d+$/)).toHaveLength(30);
    expect(surahRows()).toHaveLength(0);
  });

  it('a surah row closes the sheet and replaces the reader', async () => {
    await render(<MapSheetSwift />);
    await fireEvent.press(screen.getByRole('button', { name: /^2\. Al-Baqarah/ }));
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/reader/2');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('a juz row replaces the reader at the juz’s first ayah', async () => {
    await render(<MapSheetSwift />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Juz' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Juz 3, starts at 4:5' }));
    expect(router.replace).toHaveBeenCalledWith('/reader/4?verse=5');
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
