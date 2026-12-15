import { renderHook } from '@testing-library/react-native';
import { useVerses } from '../../../api/queries';
import { useSampleAyat } from '../useSampleAyat';

jest.mock('../../../api/queries', () => ({ useVerses: jest.fn() }));

// Stand-in strings, not Quran: the hook must hand back whatever the reader fetched, untouched.
const verses = [
  { verseKey: '1:1', textUthmani: 'one two three four' },
  { verseKey: '1:2', textUthmani: 'five six' },
];

it('gives the fetched ayah and its first words, in order', async () => {
  (useVerses as jest.Mock).mockReturnValue({ data: verses });
  const { result } = await renderHook(() => useSampleAyat());
  expect(useVerses).toHaveBeenCalledWith(1, expect.anything());
  expect(result.current.ayah(2)).toBe('five six');
  expect(result.current.words(1, 2)).toBe('one two');
});

it('gives nothing, never other text, until the verses arrive', async () => {
  (useVerses as jest.Mock).mockReturnValue({ data: undefined });
  const { result } = await renderHook(() => useSampleAyat());
  expect(result.current.ayah(1)).toBe('');
  expect(result.current.words(1, 2)).toBe('');
});
