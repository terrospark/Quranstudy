import { renderHook } from '@testing-library/react-native';
import { useVerses } from '../../../api/queries';
import { useSampleAyat } from '../useSampleAyat';

jest.mock('../../../api/queries', () => ({ useVerses: jest.fn() }));

// Stand-in strings, not Quran: the hook must hand back whatever the reader fetched, untouched.
const verses = [
  { verseKey: '1:1', textUthmani: 'one two three four' },
  { verseKey: '1:2', textUthmani: 'five six' },
];

it('gives the ayah exactly as fetched', async () => {
  (useVerses as jest.Mock).mockReturnValue({ data: verses });
  const { result } = await renderHook(() => useSampleAyat());
  expect(useVerses).toHaveBeenCalledWith(1, expect.anything());
  expect(result.current.verse(2)).toBe(verses[1]);
});

it('gives nothing, never other text, until the verses arrive', async () => {
  (useVerses as jest.Mock).mockReturnValue({ data: undefined });
  const { result } = await renderHook(() => useSampleAyat());
  expect(result.current.verse(1)).toBeUndefined();
});
