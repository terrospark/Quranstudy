import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useVerses } from '../../../api/queries';
import { copy } from '../../../copy';
import { TAJWEED_RULES } from '../tajweed';
import { TajweedLegend } from '../TajweedLegend';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useVerses: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (location: string, textTajweed?: string) => ({ location, textTajweed });
const verses = [
  { verseKey: '1:1', words: [word('1:1:1', '<rule class=ham_wasl>ٱ</rule>لْحَمْ<rule class=qalaqah>دُ</rule>'), word('1:1:2', 'لِلَّهِ')] },
  { verseKey: '1:2', words: [word('1:2:1', 'أَ<rule class=qalaqah>بْ</rule><rule class=qalaqah>دً</rule>ا'), word('1:2:2')] },
];

beforeEach(() => {
  (router.push as jest.Mock).mockClear();
  (useVerses as jest.Mock).mockReturnValue({ data: undefined });
});

it('shows every Tajweed rule in the colour key', async () => {
  await render(<TajweedLegend />);
  expect(screen.getByTestId('tajweed-legend')).toBeTruthy();
  for (const { rule, name, description } of TAJWEED_RULES) {
    expect(screen.getByTestId(`tajweed-rule-${rule}`)).toBeTruthy();
    expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText(description)).toBeTruthy();
  }
  // Opened without a surah there is nothing to count or tap.
  expect(screen.queryByText(copy.tajweedTapHint)).toBeNull();
  expect(screen.queryByTestId('tajweed-count-qalaqah')).toBeNull();
});

it('opened from a surah, counts the words under each colour and lists them on a tap', async () => {
  (useVerses as jest.Mock).mockReturnValue({ data: verses });
  await render(<TajweedLegend chapter={1} />);
  expect(useVerses).toHaveBeenCalledWith(1);
  expect(screen.getByText(copy.tajweedTapHint)).toBeTruthy();
  // A word marked twice with one rule counts once.
  expect(screen.getByTestId('tajweed-count-qalaqah').props.children).toBe(copy.tajweedInSurah(2));
  expect(screen.getByTestId('tajweed-count-ham_wasl').props.children).toBe(copy.tajweedInSurah(1));
  expect(screen.getByTestId('tajweed-count-ghunnah').props.children).toBe(copy.tajweedNoneHere);
  expect(screen.queryByTestId('tajweed-open-ghunnah')).toBeNull();

  expect(screen.queryByTestId('tajweed-words-qalaqah')).toBeNull();
  await fireEvent.press(screen.getByTestId('tajweed-open-qalaqah'));
  expect(screen.getByTestId('tajweed-word-qalaqah-1:1:1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tajweed-word-qalaqah-1:2:1'));
  expect(router.push).toHaveBeenCalledWith('/reader/word?loc=1:2:1');
  // A second tap closes the list.
  await fireEvent.press(screen.getByTestId('tajweed-open-qalaqah'));
  expect(screen.queryByTestId('tajweed-words-qalaqah')).toBeNull();
});
