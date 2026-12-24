import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../../api/queries';
import { useVocabSummary } from '../../../api/vocab';
import { copy } from '../../../copy';
import { WordsHome } from '../WordsHome';
import { useTodayRound } from '../today/useTodayRound';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn() }));
jest.mock('../../../api/vocab', () => ({ ...jest.requireActual('../../../api/vocab'), useVocabSummary: jest.fn() }));
jest.mock('../today/useTodayRound', () => ({ useTodayRound: jest.fn(), useRoundVerses: () => ({ verseOf: () => undefined, wordOf: () => undefined, failed: () => null, retry: () => undefined }), useSendAnswers: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const summary = { mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 } };
const words = [{ lemma: 'a', location: '1:2:1', isNew: false }];
const round = (over: object = {}) => ({ day: '2026-12-23', words, answers: {}, step: 0, finished: false, before: [], ...over });
const today = (over: object = {}) => ({ phase: 'ready', round: round(), more: false, dealAgain: jest.fn(), error: null, retry: jest.fn(), ...over });
const query = (over: object = {}) => ({ data: undefined, isLoading: false, error: null, refetch: jest.fn(), ...over });
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const starts = (label: string) => new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  (router.canGoBack as jest.Mock).mockReturnValue(true);
  (useActiveLearnerId as jest.Mock).mockReturnValue('learner-1');
  (useVocabSummary as jest.Mock).mockReturnValue(query({ data: summary }));
  (useTodayRound as jest.Mock).mockReturnValue(today());
});

describe('Words home', () => {
  it('names itself and opens with one large button', async () => {
    await show(<WordsHome />);
    expect(screen.getAllByText(copy.wordsHomeTitle).length).toBeGreaterThan(0);
    expect(screen.getByText(copy.wordsHomeSub)).toBeTruthy();
    await press(copy.todayPlay);
    expect(router.push).toHaveBeenLastCalledWith('/practice/today');
  });

  it('can be played at once, while the round is still being dealt', async () => {
    (useTodayRound as jest.Mock).mockReturnValue(today({ phase: 'loading', round: undefined }));
    await show(<WordsHome />);
    await press(copy.todayPlay);
    expect(router.push).toHaveBeenLastCalledWith('/practice/today');
  });

  it('carries on with a round that was left', async () => {
    (useTodayRound as jest.Mock).mockReturnValue(today({ round: round({ step: 1 }) }));
    await show(<WordsHome />);
    expect(screen.getByRole('button', { name: copy.todayContinue })).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.todayPlay })).toBeNull();
  });

  it('deals another round only when it is asked for', async () => {
    const dealAgain = jest.fn();
    (useTodayRound as jest.Mock).mockReturnValue(today({ round: round({ finished: true }), more: true, dealAgain }));
    await show(<WordsHome />);
    expect(dealAgain).not.toHaveBeenCalled();
    await press(copy.todayMore);
    expect(dealAgain).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith('/practice/today');
  });

  it.each([
    ['nothing is due', today({ phase: 'none', round: undefined })],
    ['the round is done and nothing is left', today({ round: round({ finished: true }) })],
  ])('has no button to nowhere when %s', async (_name, value) => {
    (useTodayRound as jest.Mock).mockReturnValue(value);
    await show(<WordsHome />);
    expect(screen.getByText(copy.todayNone)).toBeTruthy();
    for (const name of [copy.todayPlay, copy.todayMore, copy.todayContinue]) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('lists every way to practise as rows in one quieter card', async () => {
    await show(<WordsHome />);
    expect(screen.getByText(copy.wordsMoreWays)).toBeTruthy();
    expect(screen.getByRole('button', { name: `${copy.wordsBySurah}, ${copy.wordsBySurahIntro}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.audioQuestions })).toBeTruthy();
  });

  it('opens each kind of practice exactly where Learn used to', async () => {
    await show(<WordsHome />);
    await press(starts(copy.quickPractice));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=meaning');
    await press(starts(copy.wordPathTitle));
    expect(router.push).toHaveBeenLastCalledWith('/practice/word-path');
    await press(starts(copy.wordsBySurah));
    expect(router.push).toHaveBeenLastCalledWith('/practice/surah');
    await press(starts(copy.audioQuestions));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=audio');
    await press(starts(copy.reviewAndStrengthen));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=review');
    await press(starts(copy.allWordsTitle + ','));
    expect(router.push).toHaveBeenLastCalledWith('/practice/words');
  });

  it('shows how much of the Quran the learner’s words cover, and what is due', async () => {
    await show(<WordsHome />);
    const line = copy.wordsCoverageLine(57, 1000, 0.6000000000000001);
    expect(screen.getByRole('button', { name: `${copy.allWordsTitle}, ${line}` })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: copy.wordsCoverageBarLabel(0.4, 0.2, 0.4) })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${copy.reviewAndStrengthen}, ${copy.dueCount(3)}` })).toBeTruthy();
  });

  it('shows no coverage while the summary loads, and keeps the rows', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ isLoading: true }));
    await show(<WordsHome />);
    expect(screen.getByRole('button', { name: copy.allWordsTitle })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('shows no coverage when the summary fails, and offers one retry', async () => {
    const refetch = jest.fn();
    (useVocabSummary as jest.Mock).mockReturnValue(query({ error: new Error('Vocab unavailable'), refetch }));
    await show(<WordsHome />);
    expect(screen.getByRole('button', { name: copy.allWordsTitle })).toBeTruthy();
    await press(copy.retry);
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: starts(copy.wordPathTitle) })).toBeTruthy();
  });

  it('retries the round and the summary with the one button', async () => {
    const [refetch, retry] = [jest.fn(), jest.fn()];
    (useVocabSummary as jest.Mock).mockReturnValue(query({ error: new Error('Offline'), refetch }));
    (useTodayRound as jest.Mock).mockReturnValue(today({ phase: 'error', round: undefined, error: new Error('Offline'), retry }));
    await show(<WordsHome />);
    expect(screen.getAllByRole('button', { name: copy.retry })).toHaveLength(1);
    await press(copy.retry);
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('goes back, or to Learn when there is nowhere to go back to', async () => {
    const first = await show(<WordsHome />);
    await press(copy.readerBack);
    expect(router.back).toHaveBeenCalledTimes(1);
    await first.unmount();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await show(<WordsHome />);
    await press(copy.readerBack);
    expect(router.replace).toHaveBeenLastCalledWith('/learn');
  });

  it('asks for a profile when the account has no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    (useVocabSummary as jest.Mock).mockReturnValue(query());
    await show(<WordsHome />);
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.todayPlay })).toBeNull();
  });
});
