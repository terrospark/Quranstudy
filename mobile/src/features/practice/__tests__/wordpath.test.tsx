import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { WordPathScreen } from '../WordPathScreen';
import { WordPathSwift } from '../swift/WordPathSwift';
import { useWordPathSession } from '../useWordPathSession';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../useWordPathSession', () => ({
  ...jest.requireActual('../useWordPathSession'),
  useWordPathSession: jest.fn(),
}));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));

const item = (lemma: string, gloss: string, state: string, over: object = {}) => ({
  lemma,
  gloss,
  pos: 'noun',
  occurrences: 2699,
  surahSpread: 85,
  state,
  example: '1:1:2',
  verseKey: '1:1',
  root: '',
  groupKey: 'ا ل ه',
  ...over,
});
const allah = item('ٱللَّه', 'Allah', 'new');
const rabb = item('رَبّ', 'Lord', 'learning', { occurrences: 975, groupKey: 'ر ب ب' });
const yawm = item('يَوْم', 'day', 'mastered', { occurrences: 405, groupKey: 'ي و م' });

const session = (over: object = {}) => ({
  learnerId: 'L1',
  mode: 'path',
  selectMode: jest.fn(),
  stage: 50,
  stages: [
    { count: 50, unlocked: true, coverage: 0.5, complete: false },
    { count: 150, unlocked: false, coverage: 0, complete: false },
  ],
  activeStageStatus: { count: 50, unlocked: true, coverage: 0.5, complete: false },
  selectStage: jest.fn(),
  items: [allah, rabb, yawm],
  pathTotal: 50,
  newWordsPerDay: 10,
  newWordsRemainingToday: 4,
  setNewWordsPerDay: jest.fn(),
  settingError: null,
  settingPending: false,
  pathLoading: false,
  pathError: null,
  retryPath: jest.fn(),
  hasMore: true,
  loadMore: jest.fn(),
  selectedPathItem: null,
  selectWord: jest.fn(),
  currentDue: null,
  remainingDue: 0,
  dueLoading: false,
  dueError: null,
  retryDue: jest.fn(),
  revealed: false,
  reveal: jest.fn(),
  verse: undefined,
  versesLoading: false,
  versesError: null,
  retryVerses: jest.fn(),
  word: undefined,
  root: undefined,
  rootLetters: '',
  rootLoading: false,
  startWord: jest.fn(),
  startPending: false,
  startError: null,
  startErrorCode: undefined,
  startSuccess: false,
  rate: jest.fn(),
  retryRate: jest.fn(),
  reviewPending: false,
  saveError: null,
  pendingRating: null,
  ...over,
});
const due = { lemma: 'رَبّ', gloss: 'Lord', example: '1:2:4', nextIntervals: { again: '10m', hard: '1d', good: '3d', easy: '7d' } };

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const given = (view: object) => (useWordPathSession as jest.Mock).mockReturnValue(view);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  (router.canGoBack as jest.Mock).mockReturnValue(true);
});

describe.each([
  ['native', WordPathScreen],
  ['SwiftUI', WordPathSwift],
])('Word path (%s)', (_name, Screen) => {
  it('the path: title, what is left today, the stage and its words, all from copy', async () => {
    given(session());
    await show(<Screen />);
    expect(screen.getAllByText(copy.wordPathTitle).length).toBeGreaterThan(0);
    expect(screen.getByText(copy.wordPathIntro)).toBeTruthy();
    expect(screen.getByText(copy.wordPathNewLeft(4))).toBeTruthy();
    expect(screen.getByText(copy.wordPathListTitle(50, 50))).toBeTruthy();
    expect(screen.getByText('Lord')).toBeTruthy();
    expect(screen.queryAllByText(/First 50/).length).toBeGreaterThan(0);
    await press(copy.wordPathLoadMore);
    expect(screen.queryByText('Load more words')).toBeTruthy();
  });

  it('a chosen word offers to start it; a learned one says so', async () => {
    const view = session({ selectedPathItem: allah, rootLetters: 'ا ل ه' });
    given(view);
    const first = await show(<Screen />);
    expect(screen.getByText(copy.wordPathRelated('ا ل ه'))).toBeTruthy();
    await press(copy.wordPathStart);
    expect(view.startWord).toHaveBeenCalled();
    await first.unmount();
    given(session({ selectedPathItem: rabb, startSuccess: true }));
    await show(<Screen />);
    expect(screen.getByRole('button', { name: copy.wordPathInPath })).toBeTruthy();
  });

  it('says when the daily limit is reached, and when a stage is locked', async () => {
    given(
      session({
        newWordsRemainingToday: 0,
        stage: 150,
        activeStageStatus: { count: 150, unlocked: false, coverage: 0, complete: false },
        items: [],
      }),
    );
    await show(<Screen />);
    expect(screen.getByText(copy.wordPathLimitReached)).toBeTruthy();
    expect(screen.getByText(copy.wordPathStageLocked)).toBeTruthy();
    expect(screen.getByText(copy.wordPathNoWordsLocked)).toBeTruthy();
  });

  it('review: nothing due says so', async () => {
    given(session({ mode: 'review' }));
    await show(<Screen />);
    expect(screen.getByText(copy.wordPathCaughtUp)).toBeTruthy();
    expect(screen.getByText(copy.wordPathNothingDue)).toBeTruthy();
  });

  it('review: reveal, then four ratings with the real next interval', async () => {
    const hidden = session({ mode: 'review', currentDue: due, remainingDue: 3 });
    given(hidden);
    const first = await show(<Screen />);
    expect(screen.getByText(copy.dueCount(3))).toBeTruthy();
    await press(copy.wordPathReveal);
    expect(hidden.reveal).toHaveBeenCalled();
    await first.unmount();
    const open = session({ mode: 'review', currentDue: due, remainingDue: 3, revealed: true });
    given(open);
    await show(<Screen />);
    for (const [label, gap] of [
      [copy.wordRateAgain, '10m'],
      [copy.wordRateHard, '1d'],
      [copy.wordRateGood, '3d'],
      [copy.wordRateEasy, '7d'],
    ]) {
      expect(screen.getByRole('button', { name: `${label} · ${gap}` })).toBeTruthy();
    }
    await press(`${copy.wordRateGood} · 3d`);
    expect(open.rate).toHaveBeenCalledWith('good');
  });

  it('review: a failed save says the word has not advanced and offers a retry', async () => {
    const view = session({ mode: 'review', currentDue: due, remainingDue: 1, revealed: true, saveError: new Error('x') });
    given(view);
    await show(<Screen />);
    expect(screen.getByText(copy.wordPathSaveError)).toBeTruthy();
    await press(copy.wordPathRetrySave);
    expect(view.retryRate).toHaveBeenCalled();
  });

  it('the review tab carries the number due', async () => {
    const view = session({ remainingDue: 5 });
    given(view);
    await show(<Screen />);
    await press(copy.wordPathReviewCount(5));
    expect(view.selectMode).toHaveBeenCalledWith('review');
  });

  it('back goes back, or to Learn when there is nowhere to go back to', async () => {
    given(session());
    await show(<Screen />);
    await press(copy.readerBack);
    expect(router.back).toHaveBeenCalled();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await press(copy.readerBack);
    expect(router.replace).toHaveBeenCalledWith('/learn');
  });

  it('a word that is its own group is shown once; a root still heads its words', async () => {
    given(session({ items: [allah, item('no-root', 'he', 'new', { groupKey: 'no-root' })] }));
    await show(<Screen />);
    expect(screen.getAllByText('no-root')).toHaveLength(1);
    expect(screen.getByText('ا ل ه')).toBeTruthy();
  });
});
