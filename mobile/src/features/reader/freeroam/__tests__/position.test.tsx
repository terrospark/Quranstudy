import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';
import { useChapters, useVersesByPage } from '../../../../api/queries';
import type { Chapter, Verse, Word } from '../../../../api/types';
import { FreeroamHeader } from '../FreeroamHeader';
import { Platform } from 'react-native';
import { useFreeroamPosition } from '../useFreeroamPosition';

jest.mock('../../../../api/queries', () => ({ useChapters: jest.fn(), useVersesByPage: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

function word(key: string, position: number, page: number, line: number, charType = 'word'): Word {
  return {
    position,
    charType,
    textUthmani: charType === 'word' ? 'ك' : '',
    textImlaei: '',
    textIndopak: '',
    translation: { text: 'g', languageName: 'english' },
    transliteration: { text: 't', languageName: 'english' },
    audioUrl: null,
    pageNumber: page,
    lineNumber: line,
    location: `${key}:${position}`,
  };
}

const verse = (chapter: number, n: number, page: number, line: number, juz: number): Verse => ({
  id: chapter * 1000 + n,
  verseKey: `${chapter}:${n}`,
  verseNumber: n,
  textUthmani: '',
  pageNumber: page,
  juzNumber: juz,
  words: [word(`${chapter}:${n}`, 1, page, line), word(`${chapter}:${n}`, 2, page, line, 'end')],
  translations: [],
});

/** Page 420 is wholly Al-Ahzab (33); page 421 ends surah 33 and opens surah 34 near the foot. */
const verses: Verse[] = [
  verse(33, 40, 420, 1, 21),
  verse(33, 41, 420, 8, 21),
  verse(33, 72, 421, 1, 22),
  verse(34, 1, 421, 14, 22),
];

const chapters = [
  { id: 33, nameArabic: 'الأحزاب', nameSimple: 'Al-Ahzab' },
  { id: 34, nameArabic: 'سبأ', nameSimple: 'Saba' },
] as unknown as Chapter[];

beforeEach(() => {
  (useVersesByPage as jest.Mock).mockImplementation((page: number) => ({
    data: verses.filter((v) => v.pageNumber === page),
    isLoading: false,
  }));
  (useChapters as jest.Mock).mockReturnValue({ data: chapters });
});

describe('useFreeroamPosition', () => {
  it('reports the page, juz and surah of the page in view', async () => {
    const { result } = await renderHook(() => useFreeroamPosition());
    await act(async () => result.current.onViewableChange([420]));
    expect(result.current.page).toBe(420);
    expect(result.current.juz).toBe(21);
    expect(result.current.chapter).toBe(33);
  });

  it('takes the topmost page when several are in view', async () => {
    const { result } = await renderHook(() => useFreeroamPosition());
    await act(async () => result.current.onViewableChange([421, 420]));
    expect(result.current.page).toBe(420);
  });

  it('names the surah at the top of the screen when two surahs share a page', async () => {
    const { result } = await renderHook(() => useFreeroamPosition());
    await act(async () => result.current.onViewableChange([421], 0));
    expect(result.current.chapter).toBe(33);
    await act(async () => result.current.onViewableChange([421], 0.95));
    expect(result.current.chapter).toBe(34);
  });
});

describe('FreeroamHeader as it tucks away while reading', () => {
  const header = (over: Partial<React.ComponentProps<typeof FreeroamHeader>> = {}) =>
    wrap(<FreeroamHeader page={420} juz={21} chapterName="Al-Ahzab" onBack={jest.fn()} onOpenJuz={jest.fn()} onOpenPage={jest.fn()} onOpenSurah={jest.fn()} {...over} />);

  it('folds into a capsule naming the surah and page that opens the header again when pressed', async () => {
    const onReveal = jest.fn();
    await render(header({ compact: true, onReveal }));
    expect(screen.getByTestId('freeroam-header-open', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Al-Ahzab, page 420' }));
    expect(onReveal).toHaveBeenCalledTimes(1);
  });

  it('hides the capsule from accessibility while the header is open', async () => {
    await render(header());
    expect(screen.getByTestId('freeroam-header-compact', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
  });

  it('keeps working in a green strip where there is no SwiftUI (Android)', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      const onReveal = jest.fn();
      await render(header({ compact: true, onReveal }));
      await fireEvent.press(screen.getByTestId('freeroam-header-compact'));
      expect(onReveal).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Juz 21')).toBeTruthy();
    } finally {
      jest.restoreAllMocks();
    }
  });
});

describe('FreeroamHeader', () => {
  it('shows the juz, page and surah as three pills', async () => {
    await render(
      wrap(<FreeroamHeader page={420} juz={21} chapterName="Al-Ahzab" onBack={jest.fn()} onOpenJuz={jest.fn()} onOpenPage={jest.fn()} onOpenSurah={jest.fn()} />),
    );
    expect(screen.getByText('Juz 21')).toBeTruthy();
    expect(screen.getByText('420')).toBeTruthy();
    expect(screen.getByText('Al-Ahzab')).toBeTruthy();
  });

  it('opens the matching picker when a pill is pressed', async () => {
    const onOpenJuz = jest.fn();
    const onOpenPage = jest.fn();
    const onOpenSurah = jest.fn();
    await render(
      wrap(<FreeroamHeader page={420} juz={21} chapterName="Al-Ahzab" onBack={jest.fn()} onOpenJuz={onOpenJuz} onOpenPage={onOpenPage} onOpenSurah={onOpenSurah} />),
    );
    await fireEvent.press(screen.getByTestId('freeroam-pill-juz'));
    await fireEvent.press(screen.getByTestId('freeroam-pill-page'));
    await fireEvent.press(screen.getByTestId('freeroam-pill-surah'));
    expect(onOpenJuz).toHaveBeenCalledTimes(1);
    expect(onOpenPage).toHaveBeenCalledTimes(1);
    expect(onOpenSurah).toHaveBeenCalledTimes(1);
  });
});
