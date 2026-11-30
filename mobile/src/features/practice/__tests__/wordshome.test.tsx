import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../../api/queries';
import { useVocabSummary } from '../../../api/vocab';
import { copy } from '../../../copy';
import { useHeroWord } from '../useHeroWord';
import { WordsHome } from '../WordsHome';
import { WordsHomeSwift } from '../swift/WordsHomeSwift';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn() }));
jest.mock('../../../api/vocab', () => ({ ...jest.requireActual('../../../api/vocab'), useVocabSummary: jest.fn() }));
jest.mock('../useHeroWord', () => ({ useHeroWord: jest.fn() }));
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
  (useHeroWord as jest.Mock).mockReturnValue(null);
});

describe.each([
  ['native', WordsHome],
  ['SwiftUI', WordsHomeSwift],
])('Words home (%s)', (_name, Screen) => {
  it('names itself and says what it is for', async () => {
    await show(<Screen />);
    // The screen title and the Words card share the word "Words".
    expect(screen.getAllByText(copy.wordsHomeTitle).length).toBeGreaterThan(0);
    expect(screen.getByText(copy.wordsHomeSub)).toBeTruthy();
    expect(screen.getByText(copy.quickPracticeBody)).toBeTruthy();
  });

  it('starts quick practice from the hero when nothing is due, with surah choice left to Words by surah', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ data: { ...summary, due: 0 } }));
    await show(<Screen />);
    await press(copy.quickPractice);
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=meaning');
    expect(screen.queryByText(copy.customPractice)).toBeNull();
  });

  it('leads with a due word and its root, and reviews what is due in one tap', async () => {
    (useHeroWord as jest.Mock).mockReturnValue({ lemma: 'كَتَبَ', gloss: 'wrote', root: 'كتب' });
    await show(<Screen />);
    expect(screen.getByTestId('words-hero')).toBeTruthy();
    expect(screen.getByText('ك ت ب')).toBeTruthy();
    expect(screen.getByText('wrote')).toBeTruthy();
    expect(screen.getByText(copy.wordsHeroDue(3))).toBeTruthy();
    expect(screen.getByLabelText(`كَتَبَ, ${copy.wordsHeroRoot('كتب')}, wrote, ${copy.wordsHeroDue(3)}`)).toBeTruthy();
    await press(copy.wordsReviewN(3));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=review');
    expect(screen.queryByRole('button', { name: copy.quickPractice })).toBeNull();
  });

  it('offers a frequent new word when nothing is due', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ data: { ...summary, due: 0 } }));
    (useHeroWord as jest.Mock).mockReturnValue({ lemma: 'عِلْم', gloss: 'knowledge', root: null });
    await show(<Screen />);
    expect(screen.getByText(copy.wordsHeroNew)).toBeTruthy();
    expect(screen.queryByTestId('words-hero-root')).toBeNull();
    await press(copy.quickPractice);
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=meaning');
  });

  it('opens each kind of practice exactly where Learn used to', async () => {
    await show(<Screen />);
    await press(starts(copy.wordPathTitle));
    expect(router.push).toHaveBeenLastCalledWith('/practice/word-path');
    await press(starts(copy.wordsBySurah));
    expect(router.push).toHaveBeenLastCalledWith('/practice/surah');
    await press(starts(copy.audioQuestions));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=audio');
    await press(starts(copy.reviewAndStrengthen));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=review');
    await press(starts(copy.wordsCardTitle + ','));
    expect(router.push).toHaveBeenLastCalledWith('/practice/words');
  });

  it('shows how much of the Quran the learner’s words cover, and what is due', async () => {
    await show(<Screen />);
    const line = copy.wordsCoverageLine(57, 1000, 0.6000000000000001);
    expect(screen.getByRole('button', { name: `${copy.wordsCardTitle}, ${line}` })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: copy.wordsCoverageBarLabel(0.4, 0.2, 0.4) })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${copy.reviewAndStrengthen}, ${copy.dueCount(3)}` })).toBeTruthy();
  });

  it('shows no coverage while the summary loads, and keeps the rows', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ isLoading: true }));
    await show(<Screen />);
    expect(screen.getAllByRole('progressbar', { name: copy.grammarLoading }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: copy.wordsCardTitle })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('shows no coverage when the summary fails, and offers one retry', async () => {
    const refetch = jest.fn();
    (useVocabSummary as jest.Mock).mockReturnValue(query({ error: new Error('Vocab unavailable'), refetch }));
    await show(<Screen />);
    expect(screen.getByRole('button', { name: copy.wordsCardTitle })).toBeTruthy();
    await press(copy.retry);
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: starts(copy.wordPathTitle) })).toBeTruthy();
  });

  it('invites a learner with no words yet to the reader', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ data: { ...summary, mastered: 0, learning: 0, due: 0 } }));
    await show(<Screen />);
    expect(screen.getByText(copy.practiceEmptyTitle)).toBeTruthy();
    await press(copy.openReader);
    expect(router.push).toHaveBeenLastCalledWith('/read');
  });

  it('goes back, or to Learn when there is nowhere to go back to', async () => {
    const first = await show(<Screen />);
    await press(copy.readerBack);
    expect(router.back).toHaveBeenCalledTimes(1);
    await first.unmount();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await show(<Screen />);
    await press(copy.readerBack);
    expect(router.replace).toHaveBeenLastCalledWith('/learn');
  });

  it('asks for a profile when the account has no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    (useVocabSummary as jest.Mock).mockReturnValue(query());
    await show(<Screen />);
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.quickPractice })).toBeNull();
  });
});
