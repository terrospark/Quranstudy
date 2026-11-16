import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChapters, useJuzs } from '../../../api/queries';
import { copy } from '../../../copy';
import type { Chapter, Juz } from '../../../api/types';
import { haptics } from '../../../haptics';
import { JuzList } from '../JuzList';
import { SurahList } from '../SurahList';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useJuzs: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const fatihah: Chapter = {
  id: 1,
  nameSimple: 'Al-Fatihah',
  nameArabic: 'الفاتحة',
  translatedName: 'The Opener',
  versesCount: 7,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: false,
};
const juz2: Juz = { number: 2, verseMapping: { 2: '142-252' } };

const query = <T,>(over: Partial<{ data: T; isLoading: boolean; error: Error | null }>) => ({
  data: undefined,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  ...over,
});

beforeEach(() => jest.clearAllMocks());

describe('SurahList', () => {
  it('shows each surah with its names and ayah count', async () => {
    (useChapters as jest.Mock).mockReturnValue(query({ data: [fatihah] }));
    await render(<SurahList />);
    expect(screen.getByText('Al-Fatihah')).toBeTruthy();
    expect(screen.getByText('الفاتحة')).toBeTruthy();
    expect(screen.getByText('The Opener · 7 ayahs')).toBeTruthy();
  });

  it('opens the reader with a selection haptic', async () => {
    (useChapters as jest.Mock).mockReturnValue(query({ data: [fatihah] }));
    await render(<SurahList />);
    await fireEvent.press(screen.getByText('Al-Fatihah'));
    expect(router.push).toHaveBeenCalledWith('/reader/1');
    expect(haptics.select).toHaveBeenCalled();
  });

  it('shows a shimmer while loading', async () => {
    (useChapters as jest.Mock).mockReturnValue(query({ isLoading: true }));
    await render(<SurahList />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
  });

  it('shows the retry card on error and refetches', async () => {
    const q = query<Chapter[]>({ error: new Error('Could not reach Jariya.') });
    (useChapters as jest.Mock).mockReturnValue(q);
    await render(<SurahList />);
    expect(screen.getByText(copy.errorSurah)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(q.refetch).toHaveBeenCalled();
  });
});

describe('JuzList', () => {
  it('opens the reader at the first ayah of the juz', async () => {
    (useJuzs as jest.Mock).mockReturnValue(query({ data: [juz2] }));
    await render(<JuzList />);
    expect(screen.getByText('Starts at 2:142')).toBeTruthy();
    await fireEvent.press(screen.getByText('Juz 2'));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=142');
    expect(haptics.select).toHaveBeenCalled();
  });

  it('shows the retry card on error and refetches', async () => {
    const q = query<Juz[]>({ error: new Error('Offline') });
    (useJuzs as jest.Mock).mockReturnValue(q);
    await render(<JuzList />);
    await fireEvent.press(screen.getByText('Try again'));
    expect(q.refetch).toHaveBeenCalled();
  });
});
