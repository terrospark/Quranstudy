import { PixelRatio, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChapters } from '../../../api/queries';
import type { Chapter } from '../../../api/types';
import { copy } from '../../../copy';
import { wordGeometry } from '../geometry';
import { surahChooserText } from '../surahChooserText';
import { SurahHeader } from '../SurahHeader';
import { SurahInfoSheet } from '../SurahInfoSheet';
import { SURAH_NAME_FONT, surahNameGlyph } from '../surahNameGlyph';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
// Placeholder words standing for what Quran Foundation returns for 1:1, never typed Quran.
const mockBasmala = {
  verseKey: '1:1',
  textUthmani: 'spoken-1:1',
  words: [1, 2, 3, 4, 5].map((n) => ({ position: n, charType: n === 5 ? 'end' : 'word', textUthmani: n === 5 ? 'end' : `b${n}`, textIndopak: `p${n}`, textImlaei: `i${n}` })),
};
jest.mock('../../../api/queries', () => ({
  useChapters: jest.fn(),
  useVerseRange: (_c: number, _from: number, to: number) => ({ data: to ? [mockBasmala] : undefined }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const araf: Chapter = {
  id: 7,
  nameSimple: "Al-A'raf",
  nameArabic: 'الأعراف',
  translatedName: 'The Heights',
  versesCount: 206,
  revelationPlace: 'makkah',
  firstPage: 151,
  bismillahPre: true,
};

beforeEach(() => (router.push as jest.Mock).mockClear());

describe('SurahHeader', () => {
  it('shows the Arabic name, the info button and the basmala', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah fontScale={1} />);
    // The name is the SurahNames calligraphy, as in the surah map, read out as the Arabic name.
    const glyph = screen.getByTestId('surah-header-glyph');
    expect(glyph.props.children).toBe(surahNameGlyph(7));
    expect(StyleSheet.flatten(glyph.props.style).fontFamily).toBe(SURAH_NAME_FONT);
    const heading = screen.getByRole('header', { name: 'الأعراف' });
    expect(heading.props.accessibilityLanguage).toBe('ar');
    expect(screen.getByText('b1 b2 b3 b4')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: surahChooserText.about }));
    expect(router.push).toHaveBeenCalledWith('/reader/info?chapter=7');
    await fireEvent.press(screen.getByRole('button', { name: copy.chipLabel("Al-A'raf") }));
    expect(router.push).toHaveBeenCalledWith('/reader/map');
  });

  it('draws a cube beside a surah revealed in Makkah', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah fontScale={1} />);
    expect(screen.getByTestId('place-mark-makkah', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('place-mark-madinah', { includeHiddenElements: true })).toBeNull();
  });

  it('draws a dome beside a surah revealed in Madinah', async () => {
    await render(<SurahHeader chapter={{ ...araf, revelationPlace: 'madinah' }} chapterId={7} showBismillah fontScale={1} />);
    expect(screen.getByTestId('place-mark-madinah', { includeHiddenElements: true })).toBeTruthy();
  });

  it('leaves the basmala out when the surah has none above it', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah={false} fontScale={1} />);
    expect(screen.queryByText('b1 b2 b3 b4')).toBeNull();
  });

  it('without chapter data it says "Surah 7" and the info button is disabled', async () => {
    await render(<SurahHeader chapter={undefined} chapterId={7} showBismillah={false} fontScale={1} />);
    expect(screen.getByText('Surah 7')).toBeTruthy();
    const info = screen.getByRole('button', { name: surahChooserText.about });
    expect(info.props.accessibilityState).toMatchObject({ disabled: true });
    expect(StyleSheet.flatten(info.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('the basmala line height follows the word geometry', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah fontScale={1.4} />);
    const style = StyleSheet.flatten(screen.getByText('b1 b2 b3 b4').props.style);
    expect(style.lineHeight).toBeCloseTo(wordGeometry(1.4, PixelRatio.getFontScale()).arabicLine);
  });
});

describe('SurahInfoSheet', () => {
  it('shows the names, the verse count and where it was revealed', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: [araf], isLoading: false, error: null, refetch: jest.fn() });
    await render(<SurahInfoSheet chapterId={7} />);
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getByText('The Heights')).toBeTruthy();
    expect(screen.getByText('206 ayat')).toBeTruthy();
    expect(screen.getByText('Makkah')).toBeTruthy();
  });
});
