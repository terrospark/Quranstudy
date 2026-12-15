import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useVersesByPage } from '../../../api/queries';
import { copy } from '../../../copy';
import { page3Passage, page3Verses } from '../../../test-utils/page3';
import { useQcfPageFont } from '../../reader/qcfFont';
import { RecitePanel, RecitePanelError } from '../RecitePanel';
import { passageIdOf, useRecitedToday } from '../recitedToday';
import { recitedWords } from '../recitedWords';
import { useReciteChoice } from '../reciteChoice';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useVersesByPage: jest.fn() }));
jest.mock('../../reader/qcfFont', () => ({ useQcfPageFont: jest.fn(() => null) }));

const passage = page3Passage(8, 9);
const tones = { card: '#111', outline: '#222', ink: '#eee', soft: '#aaa', gold: '#c9a227' };

beforeEach(() => {
  (router.push as jest.Mock).mockClear();
  (useVersesByPage as jest.Mock).mockReturnValue({ data: page3Verses });
  useRecitedToday.setState({ last: null });
  useReciteChoice.setState({ chapter: null });
});

it('Change opens the surah sheet', async () => {
  await render(<RecitePanel passage={passage} tones={tones} />);
  await fireEvent.press(screen.getByRole('button', { name: `${copy.chooseSurah}, ${passage.surahName}` }));
  expect(router.push).toHaveBeenCalledWith('/recite-surah');
});

it('a chosen surah is not described as ayat the learner knows', async () => {
  useReciteChoice.setState({ chapter: 2 });
  await render(<RecitePanel passage={passage} tones={tones} />);
  expect(screen.getByText(copy.recitePanelBodyChosen(2))).toBeTruthy();
  expect(screen.queryByText(copy.recitePanelBody(2))).toBeNull();
});

it('before reciting: the passage, its page, and a Recite button that opens the recitation screen', async () => {
  await render(<RecitePanel passage={passage} tones={tones} />);
  expect(screen.getByRole('header', { name: copy.recitePanelTitle })).toBeTruthy();
  expect(screen.getByText(copy.recitePanelBody(2))).toBeTruthy();
  // A picture only: hidden from screen readers, which hear the place line instead.
  expect(screen.getByTestId('recite-thumbnail', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('recite-thumbnail')).toBeNull();
  // The thumbnail starts the page font loading, so the screen opens with it ready.
  expect(useQcfPageFont).toHaveBeenCalledWith(3, true);
  expect(screen.getByText(copy.reciteBegin)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: copy.reciteOpenPage }));
  expect(router.push).toHaveBeenCalledWith('/recite');
});

it('once recited today: the thread and one line of what happened', async () => {
  useRecitedToday.getState().save({ passageId: passageIdOf(passage), marks: [{ index: 1, kind: 'peek' }], total: 10, ayahStarts: [0] });
  await render(<RecitePanel passage={passage} tones={tones} />);
  expect(screen.getByText(copy.reciteRecitedToday)).toBeTruthy();
  expect(screen.getByText(copy.reciteDoneCounts(0, 0, 1, 0))).toBeTruthy();
  expect(screen.getByText(copy.reciteAgain)).toBeTruthy();
});

it("yesterday's or another passage's result is not shown", async () => {
  useRecitedToday.getState().save({ passageId: passageIdOf({ chapter: 2, from: 1, to: 5 }), marks: [], total: 10, ayahStarts: [0] });
  await render(<RecitePanel passage={passage} tones={tones} />);
  expect(screen.getByText(copy.recitePanelBody(2))).toBeTruthy();
  expect(screen.queryByText(copy.reciteRecitedToday)).toBeNull();
});

describe('recitedWords', () => {
  it('blank before reciting; said, or helped where peeked or given, once recited', () => {
    expect(recitedWords(passage, null).every((w) => w.state === 'hidden')).toBe(true);
    const words = recitedWords(passage, {
      date: 'x',
      passageId: passageIdOf(passage),
      total: 0,
      ayahStarts: [0],
      marks: [
        { index: 0, kind: 'saidForYou' },
        { index: 1, kind: 'peek' },
        { index: 2, kind: 'pause' },
      ],
    });
    expect(words.slice(0, 4).map((w) => [w.state, w.corrected, w.paused])).toEqual([
      ['helped', true, false],
      ['helped', false, false],
      ['said', false, true],
      ['said', false, false],
    ]);
  });
});

it('when a chosen surah will not load, the learner can go back to the suggestion', async () => {
  const retry = jest.fn();
  useReciteChoice.setState({ chapter: 2 });
  await render(<RecitePanelError onRetry={retry} />);
  await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
  expect(retry).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: copy.reciteSuggested }));
  expect(useReciteChoice.getState().chapter).toBeNull();
});

it('with nothing chosen, a load failure offers only Retry', async () => {
  useReciteChoice.setState({ chapter: null });
  await render(<RecitePanelError onRetry={jest.fn()} />);
  expect(screen.queryByRole('button', { name: copy.reciteSuggested })).toBeNull();
});
