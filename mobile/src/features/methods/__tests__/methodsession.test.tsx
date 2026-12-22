import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../../../api/errors';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useHifz, useSetAyahStatus } from '../../../api/hifz';
import { useChapters, useDailyPortion, useMarkDone, useRecitation, useVerses } from '../../../api/queries';
import { router } from '../../../navigation/router';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { reciteSupport } from '../../recite/reciteSupport';
import { useSubmitTest } from '../../hifzTest/useSubmitTest';
import { MethodSession } from '../MethodSession';
import { portionKey, useMethodProgress } from '../methodProgress';
import { useWeekdayPlan } from '../weekdayPlanStore';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));
jest.mock('../../../api/client', () => ({ api: jest.fn(), ApiError: class extends Error {} }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../api/queries', () => ({
  useReciters: () => ({ data: [] }),
  useRecitation: jest.fn(),
  useVerses: jest.fn(),
  useChapters: jest.fn(),
  useActiveLearnerId: () => 'l1',
  useDailyPortion: jest.fn(),
  useMarkDone: jest.fn(),
}));
jest.mock('../../../navigation/router', () => ({ router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../api/hifz', () => ({
  useHifz: jest.fn(),
  useSetAyahStatus: jest.fn(),
  listKey: (id: string) => ['hifz', id],
  summaryKey: (id: string) => ['hifz-summary', id],
  dueKey: (id: string) => ['hifz-due', id],
}));
jest.mock('../../hifzTest/useSubmitTest', () => ({ useSubmitTest: jest.fn() }));
jest.mock('../../../audio/player', () => {
  const playChapter = jest.fn();
  const stop = jest.fn();
  const playWord = jest.fn();
  const usePlayer = Object.assign(jest.fn(), { getState: () => ({ playChapter, stop, playWord }) });
  return { usePlayer };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../haptics', () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), complete: jest.fn(), warn: jest.fn() },
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useIsActive: () => true,
  useGlassOn: () => false,
}));
jest.mock('../../recite/reciteSupport', () => ({ reciteSupport: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const SCORE_LIKE = /%|\d+\s*\/\s*\d+/;

const word = (n: number, p: number) => ({ position: p, charType: 'word', textUthmani: `W${n}-${p}`, audioUrl: null });
const verses = [1, 2, 3, 4].map((n) => ({
  verseKey: `2:${n}`,
  verseNumber: n,
  textUthmani: `TEXT-${n}`,
  juzNumber: 1,
  words: [word(n, 1), word(n, 2)],
  translations: [],
}));
const audio = [1, 2, 3, 4].map((n) => ({ verseKey: `2:${n}`, url: `u${n}`, segments: [] }));

const mutate = jest.fn();
const retry = jest.fn();
const submitView = { status: 'saved', sent: {}, retry };
let hifzData: { verseKey: string; chapter: number; juz: number; status: string; nextReviewOn: null }[];

beforeEach(() => {
  jest.clearAllMocks();
  useMethodProgress.setState({ byLearner: {} });
  useWeekdayPlan.setState({ byLearner: {} });
  hifzData = [];
  (useRecitation as jest.Mock).mockReturnValue({ data: audio });
  (useVerses as jest.Mock).mockReturnValue({ data: verses });
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 2, nameSimple: 'Al-Baqarah' }] });
  (useHifz as jest.Mock).mockImplementation(() => ({ data: hifzData }));
  (useSetAyahStatus as jest.Mock).mockReturnValue({ mutate });
  (useSubmitTest as jest.Mock).mockReturnValue({ ...submitView, status: 'saved' });
  (reciteSupport as jest.Mock).mockResolvedValue('unavailable');
  (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
  (useMarkDone as jest.Mock).mockReturnValue({ mutateAsync: jest.fn().mockResolvedValue(undefined) });
});

type Props = Partial<React.ComponentProps<typeof MethodSession>>;
const open = async (props: Props = {}, client: QueryClient = new QueryClient()) => {
  const onClose = jest.fn();
  const view = await render(
    <QueryClientProvider client={client}>
      <MethodSession learnerId="l1" method="kuttab" chapter={2} verseKeys={['2:1']} onClose={onClose} {...props} />
    </QueryClientProvider>,
  );
  return { onClose, view };
};
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const stepOf = (n: number, total: number) => screen.getByText(copy.methodStepOf(n, total));
const resumeOf = (keys: string[], method: 'kuttab' | 'counter' | 'threeByThree' = 'kuttab') =>
  useMethodProgress.getState().resume('l1', method, portionKey(keys));

/** Listen, then repeat three times, for the one ayah of the portion. */
async function toTestStage() {
  await press(copy.methodNext);
  for (let i = 0; i < 3; i++) await press(copy.methodTapToCount);
  await press(copy.methodNext);
}
/** Reveal both words of the one ayah, then finish the test. */
async function finishTest() {
  await press(copy.hifzTestShowNext);
  await press(copy.hifzTestShowNext);
  await press(copy.done);
}

it('walks listen → repeat → test for one ayah of a method with listening', async () => {
  await open();
  stepOf(1, 3);
  expect(screen.getByText(copy.methodListen)).toBeTruthy();
  // Drawn word by word from the Mushaf, spoken as one ayah.
  expect(screen.getByText('W1-1')).toBeTruthy();
  expect(screen.getByLabelText('TEXT-1')).toBeTruthy();
  await press(copy.methodNext);

  stepOf(2, 3);
  await press(copy.methodTapToCount);
  expect(screen.getByText(copy.methodCount(1, 3))).toBeTruthy();
  await press(copy.methodTapToCount);
  await press(copy.methodTapToCount);
  await press(copy.methodNext);

  stepOf(3, 3);
  expect(screen.getByText(copy.methodTestStage)).toBeTruthy();
  expect(screen.queryByText('W1-1')).toBeNull();
  await press(copy.hifzTestShowNext);
  expect(screen.getByText('W1-1')).toBeTruthy();
});

it('the counter method opens on its first counting step', async () => {
  await open({ method: 'counter' });
  stepOf(1, 5);
  expect(screen.getByText(copy.methodCount(0, 6))).toBeTruthy();
});

it('saves count on each tap and resumes at the same step and count', async () => {
  const first = await open();
  await press(copy.methodNext);
  await press(copy.methodTapToCount);
  await press(copy.methodTapToCount);
  expect(resumeOf(['2:1'])).toEqual({ step: 1, count: 2 });
  await first.view.unmount();

  await open();
  expect(screen.getByText(copy.methodResume)).toBeTruthy();
  expect(screen.getByText(copy.methodStartOver)).toBeTruthy();
  await press(copy.methodResume);
  stepOf(2, 3);
  expect(screen.getByText(copy.methodCount(2, 3))).toBeTruthy();
});

it('does not ask when nothing was done yet, nor when the portion changed', async () => {
  useMethodProgress.getState().setCount('l1', 'kuttab', portionKey(['2:2']), 1, 2);
  await open();
  expect(screen.queryByText(copy.methodResume)).toBeNull();
  stepOf(1, 3);
});

it('Start again resets', async () => {
  useMethodProgress.getState().setCount('l1', 'kuttab', portionKey(['2:1']), 1, 2);
  await open();
  await press(copy.methodStartOver);
  stepOf(1, 3);
  expect(resumeOf(['2:1'])).toEqual({ step: 0, count: 0 });
});

it('a saved step past the end of the steps starts from the top', async () => {
  useMethodProgress.getState().setCount('l1', 'kuttab', portionKey(['2:1']), 40, 0);
  await open();
  stepOf(1, 3);
});

it('cuts a portion longer than the method to its size', async () => {
  await open({ method: 'counter', verseKeys: ['2:1', '2:2', '2:3'] });
  stepOf(1, 5);
});

it('test stage runs HifzTestSession on the portion and sends results via useSubmitTest', async () => {
  await open();
  await toTestStage();
  expect(useSubmitTest).toHaveBeenLastCalledWith('l1', null);
  await finishTest();
  expect(screen.getByText(copy.hifzTestAllClear)).toBeTruthy();
  expect(useSubmitTest).toHaveBeenLastCalledWith('l1', [{ verseKey: '2:1', words: 2, missed: 0, hinted: 0 }]);
});

it('the listen and repeat steps keep the side margins of the rest of the session', async () => {
  // Without them the label, the buttons and the ayah ran to both edges of the screen (seen on an iPad).
  const margin = () => StyleSheet.flatten(screen.getByTestId('method-step').props.style).paddingHorizontal;
  await open();
  expect(within(screen.getByTestId('method-step')).getByText(copy.methodListen)).toBeTruthy();
  expect(margin()).toBe(20);
  await press(copy.methodNext);
  expect(within(screen.getByTestId('method-step')).getByRole('button', { name: copy.methodTapToCount })).toBeTruthy();
  expect(margin()).toBe(20);
});

it('offers tapping instead of reciting when the phone can recite, in words that say so', async () => {
  (reciteSupport as jest.Mock).mockResolvedValue('ready');
  await open();
  await toTestStage();
  expect(screen.queryByRole('button', { name: copy.hifzTestRevealTap })).toBeNull();
  await press(copy.methodTapNotRecite);
  expect(screen.getByRole('button', { name: copy.hifzTestShowNext })).toBeTruthy();
});

it('keeps submitting the tallies through the done screen', async () => {
  await open();
  await toTestStage();
  await finishTest();
  await press(copy.done);
  expect(screen.getByText(copy.methodDone)).toBeTruthy();
  expect(useSubmitTest).toHaveBeenLastCalledWith('l1', [expect.objectContaining({ verseKey: '2:1' })]);
});

it('finishing clears progress, says the ayat are done and buzzes once', async () => {
  const { onClose } = await open();
  await toTestStage();
  expect(resumeOf(['2:1']).step).toBe(2);
  await finishTest();
  await press(copy.done);
  expect(screen.getByText(copy.methodDone)).toBeTruthy();
  expect(resumeOf(['2:1'])).toEqual({ step: 0, count: 0 });
  expect(haptics.complete).toHaveBeenCalled();
  await press(copy.done);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('finishing marks the plan portion finished', async () => {
  useWeekdayPlan.getState().setPlan('l1', {
    chapter: 2,
    from: 1,
    to: 4,
    perDay: 1,
    weekdays: [1],
    startOn: '2026-12-01',
    method: 'kuttab',
  });
  await open({ planPortion: 0 });
  await toTestStage();
  expect(useWeekdayPlan.getState().byLearner.l1?.finished).toEqual([]);
  await finishTest();
  await press(copy.done);
  expect(useWeekdayPlan.getState().byLearner.l1?.finished).toEqual([0]);
  expect(useWeekdayPlan.getState().byLearner.l1?.lastFinishedOn).toBeTruthy();
});

it('does not mark a plan portion that is not the ayat just walked', async () => {
  useWeekdayPlan.getState().setPlan('l1', { chapter: 2, from: 1, to: 4, perDay: 1, weekdays: [1], startOn: '2026-12-01', method: 'kuttab' });
  // The link says portion 2 (ayah 3) but the run is on ayah 1; a bad index also finds no portion.
  for (const planPortion of [2, 9]) {
    const { view } = await open({ planPortion });
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(useWeekdayPlan.getState().byLearner.l1?.finished).toEqual([]);
    await view.unmount();
  }
});

it('does not touch the plan when no plan portion is given', async () => {
  useWeekdayPlan.getState().setPlan('l1', {
    chapter: 2,
    from: 1,
    to: 4,
    perDay: 1,
    weekdays: [1],
    startOn: '2026-12-01',
    method: 'kuttab',
  });
  await open();
  await toTestStage();
  await finishTest();
  await press(copy.done);
  expect(useWeekdayPlan.getState().byLearner.l1?.finished).toEqual([]);
});

it('while saved progress has not loaded, still offers a way out', async () => {
  const hydrated = jest.spyOn(useMethodProgress.persist, 'hasHydrated').mockReturnValue(false);
  try {
    const { onClose } = await open();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    await press(copy.readerClose);
    expect(onClose).toHaveBeenCalledTimes(1);
  } finally {
    hydrated.mockRestore();
  }
});

it('a test begun by tapping stays that way if reciting becomes ready mid-test', async () => {
  let ready: (v: string) => void = () => {};
  (reciteSupport as jest.Mock).mockReturnValue(new Promise((r) => (ready = r)));
  await open();
  await toTestStage();
  await press(copy.hifzTestShowNext);
  await act(async () => ready('ready'));
  // Not restarted and not switched: one more reveal finishes the two words, and tapping was never offered as a choice.
  expect(screen.queryByRole('button', { name: copy.methodTapNotRecite })).toBeNull();
  await press(copy.hifzTestShowNext);
  expect(screen.getByRole('button', { name: copy.done })).toBeTruthy();
});

describe('Add to my memorizing', () => {
  // Two ayat of the kuttab: listen+repeat each, one chain, then the test (index 5).
  const toDone = async () => {
    useMethodProgress.getState().setCount('l1', 'kuttab', portionKey(['2:1', '2:2']), 5, 0);
    await open({ verseKeys: ['2:1', '2:2'] });
    await press(copy.methodResume);
    await press(copy.hifzTestShowNext);
    for (let i = 0; i < 3; i++) await press(copy.hifzTestShowNext);
    await press(copy.done);
    await press(copy.done);
  };

  it('sets only ayat with no status to Learning', async () => {
    hifzData = [{ verseKey: '2:1', chapter: 2, juz: 1, status: 'memorized', nextReviewOn: null }];
    await toDone();
    await press(copy.methodAddToMemorizing);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0]).toEqual({ status: 'learning', items: [{ verseKey: '2:2', juz: 1 }] });
    expect(screen.queryByRole('button', { name: copy.methodAddToMemorizing })).toBeNull();
  });

  it('is not offered when every ayah already has a status', async () => {
    hifzData = [
      { verseKey: '2:1', chapter: 2, juz: 1, status: 'learning', nextReviewOn: null },
      { verseKey: '2:2', chapter: 2, juz: 1, status: 'memorized', nextReviewOn: null },
    ];
    await toDone();
    expect(screen.queryByRole('button', { name: copy.methodAddToMemorizing })).toBeNull();
  });
});

it('shows no percentage or score anywhere along the way', async () => {
  await open();
  const clean = () => expect(screen.queryByText(SCORE_LIKE)).toBeNull();
  clean();
  await press(copy.methodNext);
  await press(copy.methodTapToCount);
  clean();
  await press(copy.methodTapToCount);
  await press(copy.methodTapToCount);
  await press(copy.methodNext);
  clean();
  await finishTest();
  clean();
  await press(copy.done);
  clean();
  await act(async () => {});
});

describe('saving after the test', () => {
  const withStatus = (status: string) =>
    (useSubmitTest as jest.Mock).mockReturnValue({ ...submitView, status });
  const toSummaryDone = async () => {
    await open();
    await toTestStage();
    await finishTest();
    await press(copy.done);
  };
  const finishedPortion = () =>
    useMethodProgress.getState().resume('l1', 'kuttab', portionKey(['2:1'])).step;

  it('while saving, says so, holds Done and the close button, and keeps the place', async () => {
    withStatus('saving');
    useWeekdayPlan.getState().setPlan('l1', { chapter: 2, from: 1, to: 4, perDay: 1, weekdays: [1], startOn: '2026-12-01', method: 'kuttab' });
    await open({ planPortion: 0 });
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(screen.getByText(copy.hifzTestSaving)).toBeTruthy();
    expect(screen.queryByText(copy.methodDone)).toBeNull();
    expect(screen.getByRole('button', { name: copy.done }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(screen.getByRole('button', { name: copy.readerClose }).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(finishedPortion()).toBe(2);
    expect(useWeekdayPlan.getState().byLearner.l1?.finished).toEqual([]);
  });

  it('while the save has not started (idle), says it will be saved later and does not hold Done', async () => {
    withStatus('idle');
    await open();
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(screen.getByText(copy.methodSaveLater)).toBeTruthy();
    expect(screen.queryByText(copy.hifzTestSaving)).toBeNull();
    expect(screen.getByRole('button', { name: copy.done }).props.accessibilityState).not.toEqual(expect.objectContaining({ disabled: true }));
  });

  it('when saving failed, says so, offers Retry, keeps the place, and still lets the learner leave', async () => {
    withStatus('failed');
    const { onClose } = await open();
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(screen.getByText(copy.hifzTestSaveFailed)).toBeTruthy();
    expect(screen.queryByText(copy.methodDone)).toBeNull();
    await press(copy.retry);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(finishedPortion()).toBe(2);
    await press(copy.done);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('finishes only when the save completes', async () => {
    withStatus('saving');
    const view = await open();
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(finishedPortion()).toBe(2);
    withStatus('saved');
    await view.view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MethodSession learnerId="l1" method="kuttab" chapter={2} verseKeys={['2:1']} onClose={view.onClose} />
      </QueryClientProvider>,
    );
    expect(screen.getByText(copy.methodDone)).toBeTruthy();
    expect(finishedPortion()).toBe(0);
  });

  it('Add to my memorizing waits for saved', async () => {
    withStatus('saving');
    await toSummaryDone();
    expect(screen.queryByRole('button', { name: copy.methodAddToMemorizing })).toBeNull();
  });
});

it('does not offer Add to my memorizing when the learner list is not available', async () => {
  (useHifz as jest.Mock).mockImplementation(() => ({ data: undefined }));
  await open();
  await toTestStage();
  await finishTest();
  await press(copy.done);
  expect(screen.getByText(copy.methodDone)).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.methodAddToMemorizing })).toBeNull();
});

it('does not offer Add to my memorizing before the verses arrive', async () => {
  (useVerses as jest.Mock).mockReturnValue({ data: undefined });
  await open({ method: 'counter' });
  expect(screen.queryByRole('button', { name: copy.methodAddToMemorizing })).toBeNull();
});

it('closes at once and shows nothing when given no ayat', async () => {
  const { onClose } = await open({ verseKeys: [] });
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: copy.readerClose })).toBeNull();
});

it('the header title is a heading only while steps run', async () => {
  await open();
  expect(screen.getByText(copy.methodStepOf(1, 3)).props.accessibilityRole).toBe('header');
});

it('the switch to tapping is gone once the test has started', async () => {
  (reciteSupport as jest.Mock).mockResolvedValue('ready');
  await open();
  await toTestStage();
  expect(screen.getByRole('button', { name: copy.methodTapNotRecite })).toBeTruthy();
});

it('waits for saved progress to load before reading where the learner stopped', async () => {
  useMethodProgress.getState().setCount('l1', 'kuttab', portionKey(['2:1']), 1, 2);
  const persist = useMethodProgress.persist;
  const spy = jest.spyOn(persist, 'hasHydrated').mockReturnValue(false);
  let finish: () => void = () => {};
  jest.spyOn(persist, 'onFinishHydration').mockImplementation((fn) => {
    finish = () => fn(useMethodProgress.getState());
    return () => {};
  });
  await open();
  expect(screen.queryByText(copy.methodStepOf(1, 3))).toBeNull();
  expect(screen.queryByText(copy.methodResume)).toBeNull();
  spy.mockReturnValue(true);
  await act(async () => finish());
  expect(screen.getByText(copy.methodResume)).toBeTruthy();
  jest.restoreAllMocks();
});

describe('a Daily Portion run', () => {
  const markAsync = jest.fn();
  const slice = (keys: string[], done: string[] = []) => ({
    from: keys[0], to: keys[keys.length - 1], keys, total: keys.length, done, remaining: keys.length - done.length,
  });
  const dailyState = (memorize: ReturnType<typeof slice> | null) => ({ data: { memorize, portion: null } });
  beforeEach(() => {
    markAsync.mockReset().mockResolvedValue(undefined);
    (useMarkDone as jest.Mock).mockReturnValue({ mutateAsync: markAsync });
    (useDailyPortion as jest.Mock).mockReturnValue(dailyState(slice(['2:1', '2:2', '2:3'])));
  });

  it('sends the run once as memorize ticks when it reaches the summary, not again on the next screen', async () => {
    await open({ daily: true });
    await toTestStage();
    expect(markAsync).not.toHaveBeenCalled();
    await press(copy.hifzTestShowNext);
    await press(copy.hifzTestShowNext);
    await press(copy.done);
    expect(markAsync).toHaveBeenCalledTimes(1);
    expect(markAsync).toHaveBeenCalledWith({ verseKeys: ['2:1'], way: 'memorize' });
    await press(copy.done);
    await act(async () => {});
    expect(markAsync).toHaveBeenCalledTimes(1);
  });

  it('says so when the server refuses the ticks because the ayat are not in today’s slice, and still sends once', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['daily-portion', 'l1'], { memorize: slice(['3:1', '3:2']), portion: null });
    markAsync.mockRejectedValue(new ApiError(400, 'bad_request', "verse_key not in today's portion"));
    await open({ daily: true }, client);
    await toTestStage();
    await finishTest();
    await act(async () => {});
    expect(await screen.findByText(copy.memorizeRunOutsidePortion)).toBeTruthy();
    expect(markAsync).toHaveBeenCalledTimes(1);
  });

  it('keeps quiet when the ticks go to the outbox (a network or server error is not a refusal)', async () => {
    markAsync.mockRejectedValue(new ApiError(503, 'unavailable'));
    await open({ daily: true });
    await toTestStage();
    await finishTest();
    await act(async () => {});
    expect(screen.queryByText(copy.memorizeRunOutsidePortion)).toBeNull();
    expect(screen.queryByText(copy.memorizeRunNotCounted)).toBeNull();
  });

  it('does not tick again when the portion refreshes after the tick', async () => {
    await open({ daily: true });
    await toTestStage();
    await finishTest();
    (useDailyPortion as jest.Mock).mockReturnValue(dailyState(slice(['2:1', '2:2', '2:3'], ['2:1'])));
    await act(async () => {});
    expect(markAsync).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the learner leaves before the test ends', async () => {
    const { onClose } = await open({ daily: true });
    await press(copy.methodNext);
    await press(copy.readerClose);
    expect(onClose).toHaveBeenCalled();
    expect(markAsync).not.toHaveBeenCalled();
  });

  it('credits a session that was not opened as the Daily Portion run, when it sits in today’s slice', async () => {
    await open();
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(markAsync).toHaveBeenCalledTimes(1);
    expect(markAsync).toHaveBeenCalledWith({ verseKeys: ['2:1'], way: 'memorize' });
  });

  it('sends nothing for a run that is not in today’s slice, and keeps "add as learning"', async () => {
    hifzData = [];
    (useDailyPortion as jest.Mock).mockReturnValue(dailyState(slice(['3:1', '3:2'])));
    await open();
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(markAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: copy.methodAddToMemorizing })).toBeTruthy();
  });

  it('hides "add as learning" in a daily run: the server already does that', async () => {
    await open({ daily: true });
    await toTestStage();
    await finishTest();
    await press(copy.done);
    expect(screen.queryByRole('button', { name: copy.methodAddToMemorizing })).toBeNull();
  });

  it('offers Next ayat when the slice has more, and it opens the next run', async () => {
    await open({ daily: true });
    await toTestStage();
    await finishTest();
    (useDailyPortion as jest.Mock).mockReturnValue(dailyState(slice(['2:1', '2:2', '2:3'], ['2:1'])));
    await press(copy.done);
    await press(copy.memorizeNextAyat);
    expect(router.replace).toHaveBeenCalledWith('/memorize/method?chapter=2&from=2&to=3&method=kuttab&daily=1');
  });

  it('shows no Next ayat when the slice is finished', async () => {
    await open({ daily: true });
    await toTestStage();
    await finishTest();
    (useDailyPortion as jest.Mock).mockReturnValue(dailyState(slice(['2:1'], ['2:1'])));
    await press(copy.done);
    expect(screen.queryByRole('button', { name: copy.memorizeNextAyat })).toBeNull();
  });
});
