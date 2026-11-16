import { PixelRatio, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { useChapters } from '../../../api/queries';
import type { Chapter } from '../../../api/types';
import { wordGeometry } from '../geometry';
import { SurahHeader } from '../SurahHeader';
import { SurahInfoSheet } from '../SurahInfoSheet';

jest.mock('../../../api/queries', () => ({ useChapters: jest.fn() }));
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

describe('SurahHeader', () => {
  it('shows the Arabic name, small-caps meaning, hairline and basmala without ornament', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah fontScale={1} />);
    expect(screen.getByText('الأعراف')).toBeTruthy();
    const heading = screen.getByRole('header', { name: 'الأعراف' });
    expect(heading.props.accessibilityLanguage).toBe('ar');
    expect(screen.getByText("AL-A'RAF  ·  THE HEIGHTS")).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByTestId('surah-header-hairline')).toBeTruthy();
    expect(screen.getByText('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ')).toBeTruthy();
  });

  it('leaves the basmala out when the surah has none above it', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah={false} fontScale={1} />);
    expect(screen.queryByText('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ')).toBeNull();
  });

  it('without chapter data it has a simple Surah fallback title', async () => {
    await render(<SurahHeader chapter={undefined} chapterId={7} showBismillah={false} fontScale={1} />);
    expect(screen.getByText('Surah 7')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('the basmala line height follows the word geometry', async () => {
    await render(<SurahHeader chapter={araf} chapterId={7} showBismillah fontScale={1.4} />);
    const style = StyleSheet.flatten(screen.getByText('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ').props.style);
    expect(style.lineHeight).toBeCloseTo(wordGeometry(1.4, PixelRatio.getFontScale()).arabicLine);
  });
});

describe('SurahInfoSheet', () => {
  it('shows the names, the verse count and where it was revealed', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: [araf], isLoading: false, error: null, refetch: jest.fn() });
    await render(<SurahInfoSheet chapterId={7} />);
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getByText('The Heights')).toBeTruthy();
    expect(screen.getByText('206 verses')).toBeTruthy();
    expect(screen.getByText('Makkah')).toBeTruthy();
  });
});
