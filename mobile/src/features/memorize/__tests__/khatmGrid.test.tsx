import { fireEvent, render, screen } from '@testing-library/react-native';
import { KhatmGrid } from '../KhatmGrid';
import { chapterForPage } from '../useHifzData';
import type { Chapter } from '../../../api/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('KhatmGrid', () => {
  const memorizedPages = new Set([1, 2, 562, 563]);
  const readPages = new Set([1, 2, 3, 4, 562, 563, 564]);
  const onSelectPage = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the Khatm grid with 604 cells and 30 juz columns', async () => {
    await render(
      <KhatmGrid
        memorizedPages={memorizedPages}
        readPages={readPages}
        onSelectPage={onSelectPage}
      />,
    );

    expect(screen.getByTestId('khatm-grid')).toBeTruthy();
    expect(screen.getByText('Khatm progress')).toBeTruthy();
    expect(screen.getByText('7 of 604 read · 4 memorized')).toBeTruthy();

    // Check cells
    expect(screen.getByTestId('khatm-cell-1')).toBeTruthy();
    expect(screen.getByTestId('khatm-cell-604')).toBeTruthy();
  });

  it('calls onSelectPage when a cell is tapped', async () => {
    await render(
      <KhatmGrid
        memorizedPages={memorizedPages}
        readPages={readPages}
        onSelectPage={onSelectPage}
      />,
    );

    fireEvent.press(screen.getByTestId('khatm-cell-293'));
    expect(onSelectPage).toHaveBeenCalledWith(293);
  });

  it('sets accessible labels indicating page number and status', async () => {
    await render(
      <KhatmGrid
        memorizedPages={memorizedPages}
        readPages={readPages}
        onSelectPage={onSelectPage}
      />,
    );

    // Page 1 is memorized
    expect(
      screen.getByRole('button', { name: 'Page 1, Juz 1, Memorized' }),
    ).toBeTruthy();

    // Page 3 is read
    expect(
      screen.getByRole('button', { name: 'Page 3, Juz 1, Read' }),
    ).toBeTruthy();

    // Page 10 is unread
    expect(
      screen.getByRole('button', { name: 'Page 10, Juz 1, Unread' }),
    ).toBeTruthy();
  });
});

describe('chapterForPage', () => {
  const chapters: Chapter[] = [
    { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'الفاتحة', translatedName: 'The Opener', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false },
    { id: 2, nameSimple: 'Al-Baqarah', nameArabic: 'البقرة', translatedName: 'The Cow', versesCount: 286, revelationPlace: 'madinah', firstPage: 2, bismillahPre: true },
    { id: 67, nameSimple: 'Al-Mulk', nameArabic: 'الملك', translatedName: 'The Sovereignty', versesCount: 30, revelationPlace: 'makkah', firstPage: 562, bismillahPre: true },
    { id: 114, nameSimple: 'An-Nas', nameArabic: 'الناس', translatedName: 'Mankind', versesCount: 6, revelationPlace: 'makkah', firstPage: 604, bismillahPre: true },
  ];

  it('maps page to the correct chapter', () => {
    expect(chapterForPage(1, chapters)).toBe(1);
    expect(chapterForPage(2, chapters)).toBe(2);
    expect(chapterForPage(50, chapters)).toBe(2);
    expect(chapterForPage(562, chapters)).toBe(67);
    expect(chapterForPage(604, chapters)).toBe(114);
  });
});
