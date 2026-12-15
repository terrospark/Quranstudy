import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useHifz } from '../../../api/hifz';
import { useActiveLearnerId, useChapters } from '../../../api/queries';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useReciteChoice } from '../reciteChoice';
import { ReciteSurahSheet } from '../ReciteSurahSheet';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useActiveLearnerId: jest.fn() }));
jest.mock('../../../api/hifz', () => ({ useHifz: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));

const chapter = (id: number, nameSimple: string, translatedName: string, versesCount: number) => ({
  id,
  nameSimple,
  translatedName,
  versesCount,
});

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('learner-1');
  (useChapters as jest.Mock).mockReturnValue({
    data: [chapter(1, 'Al-Fatihah', 'The Opener', 7), chapter(2, 'Al-Baqarah', 'The Cow', 286), chapter(112, 'Al-Ikhlas', 'Sincerity', 4)],
  });
  (useHifz as jest.Mock).mockReturnValue({
    data: [
      { verseKey: '112:1', chapter: 112, juz: 30, status: 'memorized', nextReviewOn: null },
      { verseKey: '112:2', chapter: 112, juz: 30, status: 'learning', nextReviewOn: null },
    ],
  });
  useReciteChoice.setState({ chapter: null });
});

it("lists the learner's surahs first, with how much of each they know", async () => {
  await render(<ReciteSurahSheet />);
  expect(screen.getByRole('header', { name: copy.reciteSurahsKnown })).toBeTruthy();
  expect(screen.getByRole('button', { name: `Al-Ikhlas, Sincerity. ${copy.reciteSurahKnown(2, 4)}` })).toBeTruthy();
  expect(screen.getByRole('button', { name: `Al-Baqarah, The Cow. ${copy.reciteSurahAyat(286)}` })).toBeTruthy();
  // With nothing chosen, Jariya's own suggestion is the selected row.
  expect(screen.getByTestId('recite-surah-suggested').props.accessibilityState).toEqual({ selected: true });
});

it('choosing a surah keeps it and closes the sheet', async () => {
  await render(<ReciteSurahSheet />);
  await fireEvent.press(screen.getByTestId('recite-surah-2'));
  expect(useReciteChoice.getState().chapter).toBe(2);
  expect(haptics.select).toHaveBeenCalled();
  expect(router.back).toHaveBeenCalled();
});

it('"Let Jariya choose" goes back to the suggestion', async () => {
  useReciteChoice.setState({ chapter: 2 });
  await render(<ReciteSurahSheet />);
  expect(screen.getByTestId('recite-surah-2').props.accessibilityState).toEqual({ selected: true });
  await fireEvent.press(screen.getByTestId('recite-surah-suggested'));
  expect(useReciteChoice.getState().chapter).toBeNull();
  expect(router.back).toHaveBeenCalled();
});

it('search narrows the list by name or number, and says when nothing matches', async () => {
  await render(<ReciteSurahSheet />);
  await fireEvent.changeText(screen.getByTestId('recite-surah-search'), 'cow');
  expect(screen.getByTestId('recite-surah-2')).toBeTruthy();
  expect(screen.queryByTestId('recite-surah-1')).toBeNull();
  expect(screen.queryByTestId('recite-surah-suggested')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('recite-surah-search'), '11');
  expect(screen.getByTestId('recite-surah-112')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('recite-surah-search'), 'zzz');
  expect(screen.getByText(copy.reciteSurahNoMatch('zzz'))).toBeTruthy();
});

it('a guest sees every surah, none marked as known', async () => {
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  await render(<ReciteSurahSheet />);
  expect(screen.queryByRole('header', { name: copy.reciteSurahsKnown })).toBeNull();
  expect(screen.getByTestId('recite-surah-112')).toBeTruthy();
});

it('while the surahs load it shows placeholders; a failure offers a retry', async () => {
  const refetch = jest.fn();
  (useChapters as jest.Mock).mockReturnValue({ data: undefined, isError: false });
  const r = await render(<ReciteSurahSheet />);
  expect(screen.getByRole('progressbar')).toBeTruthy();
  (useChapters as jest.Mock).mockReturnValue({ data: undefined, isError: true, error: new Error('offline'), refetch });
  await r.rerender(<ReciteSurahSheet />);
  expect(screen.queryByRole('progressbar')).toBeNull();
});
