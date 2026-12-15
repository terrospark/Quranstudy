import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { page3Passage, page3Verses } from '../../../test-utils/page3';
import { REPLAY_MS } from '../reciteMarks';
import { ReciteScreen } from '../ReciteScreen';
import { useRecitedToday } from '../recitedToday';
import { useReciteSession, type ReciteView, type ReciteWordState } from '../useReciteSession';

jest.mock('expo-router', () => ({
  useIsFocused: jest.fn(() => true),
  // The screen has finished opening as soon as it listens.
  useNavigation: () => ({ addListener: (_: string, cb: (e: { data: { closing: boolean } }) => void) => (cb({ data: { closing: false } }), () => {}) }),
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));
jest.mock('../../../api/queries', () => ({ versesByPageQuery: (page: number) => ({ queryKey: ['verses', page] }) }));
jest.mock('../../../api/queryClient', () => ({ queryClient: { prefetchQuery: jest.fn(() => Promise.resolve()) } }));
jest.mock('../../reader/qcfFont', () => ({ useQcfPageFont: jest.fn(() => null), ensureQcfFont: jest.fn(() => Promise.resolve(true)) }));
jest.mock('../useReciteSession', () => ({ useReciteSession: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), success: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => false,
  useLiquidGlass: () => false,
}));

const passage = page3Passage(8, 9);
const flat = passage.ayat.flatMap((a) => a.words.map((w) => ({ key: w.key, text: w.text, ayah: a.number })));

function view(said: number, over: Partial<ReciteView> = {}, last: ReciteWordState = 'current'): ReciteView {
  return {
    support: 'ready',
    listening: false,
    words: flat.map((w, i) => ({
      ...w,
      state: i < said ? 'said' : i === said ? last : 'hidden',
      slipped: false,
      paused: false,
      corrected: false,
    })),
    said,
    total: flat.length,
    helped: 0,
    slips: 0,
    complete: said >= flat.length,
    stopNote: null,
    tries: 0,
    toggle: jest.fn(),
    peek: jest.fn(),
    restart: jest.fn(),
    ...over,
  };
}

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ReciteScreen passage={passage} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  (useQuery as jest.Mock).mockReturnValue({ data: page3Verses, isError: false });
  useRecitedToday.setState({ last: null });
});

it('before starting, the star starts listening and the status says ready', async () => {
  const v = view(0);
  (useReciteSession as jest.Mock).mockReturnValue(v);
  await show();
  expect(screen.getByText(copy.reciteReady)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: copy.reciteStart }));
  expect(v.toggle).toHaveBeenCalledTimes(1);
});

it('a recited word is read out on the page; words not yet said are not', async () => {
  (useReciteSession as jest.Mock).mockReturnValue(view(2, { listening: true }));
  await show();
  const page = screen.getByTestId('recite-page');
  expect(page.props.accessibilityLabel).toBe(copy.recitePageLabel(3, `${flat[0]!.text} ${flat[1]!.text}`));
  expect(screen.getByText(copy.reciteListeningAyah(8))).toBeTruthy();
});

it('when paused mid-passage, holding the peek counts the word as help', async () => {
  const v = view(3);
  (useReciteSession as jest.Mock).mockReturnValue(v);
  await show();
  const peek = screen.getByRole('button', { name: copy.recitePeek });
  await fireEvent(peek, 'pressIn');
  await fireEvent(peek, 'pressOut');
  expect(v.peek).toHaveBeenCalledTimes(1);
});

it('finishing saves today, shows the thread, and replays then stops cleanly', async () => {
  jest.useFakeTimers();
  try {
    (useReciteSession as jest.Mock).mockReturnValue(view(flat.length));
    const { unmount } = await show();
    expect(screen.getByText(copy.reciteDoneClean)).toBeTruthy();
    expect(useRecitedToday.getState().last?.total).toBe(flat.length);
    expect(screen.getByTestId('recite-thread')).toBeTruthy();
    expect(haptics.success).toHaveBeenCalledTimes(1);
    // The star now starts the passage again, and says so.
    expect(screen.getByRole('button', { name: copy.reciteAgain })).toBeTruthy();
    const timeouts = jest.spyOn(globalThis, 'setTimeout');
    const replaySteps = () => timeouts.mock.calls.filter(([, ms]) => (Object.values(REPLAY_MS) as number[]).includes(ms ?? -1)).length;
    await fireEvent.press(screen.getByRole('button', { name: copy.reciteWatch }));
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(replaySteps()).toBeGreaterThan(1);
    // Closing the screen stops the replay: no further steps are scheduled.
    await unmount();
    const atClose = replaySteps();
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(replaySteps()).toBe(atClose);
  } finally {
    jest.restoreAllMocks();
    jest.useRealTimers();
  }
});

it('the dock reads out how many ayat are recited, as one value', async () => {
  // Words 0-2 are ayah 8's (page3Passage(8, 9)); the next word is in ayah 9.
  const firstAyah = passage.ayat[0]!.words.length;
  (useReciteSession as jest.Mock).mockReturnValue(view(firstAyah));
  await show();
  const dock = screen.getByTestId('recite-dock-ayat');
  expect(dock.props.accessibilityRole).toBe('progressbar');
  expect(dock.props.accessibilityLabel).toBe(copy.reciteDockProgress(1, 2));
  expect(dock.props.accessibilityValue).toEqual({ min: 0, max: 2, now: 1 });
});

it('the star gives a tap of feedback', async () => {
  (useReciteSession as jest.Mock).mockReturnValue(view(0));
  await show();
  (haptics.select as jest.Mock).mockClear();
  await fireEvent.press(screen.getByRole('button', { name: copy.reciteStart }));
  expect(haptics.select).toHaveBeenCalledTimes(1);
});

it('while the page loads, a blank page stands in for it', async () => {
  (useQuery as jest.Mock).mockReturnValue({ data: undefined, isError: false });
  (useReciteSession as jest.Mock).mockReturnValue(view(0));
  await show();
  expect(screen.getByTestId('recite-page-skeleton').props.accessibilityLabel).toBe(copy.grammarLoading);
  expect(screen.queryByTestId('recite-page')).toBeNull();
});

it('closing goes back; the style button opens the mushaf styles', async () => {
  (useReciteSession as jest.Mock).mockReturnValue(view(0));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: copy.reciteClose }));
  expect(router.back).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: copy.reciteStyle }));
  expect(router.push).toHaveBeenCalledWith('/mushaf-style');
});

it('when the microphone is denied, offers settings and review instead', async () => {
  (useReciteSession as jest.Mock).mockReturnValue(view(0, { support: 'denied' }));
  await show();
  expect(screen.getByRole('button', { name: copy.reciteOpenSettings })).toBeTruthy();
  expect(screen.queryByTestId('recite-page')).toBeNull();
  // No star to tap when reciting is not possible; review opens the review screen.
  expect(screen.queryByRole('button', { name: copy.reciteStart })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: copy.nextUpReviewCta }));
  expect(router.replace).toHaveBeenCalledWith('/review');
});

it('when blocked, it shows the message even before the page has loaded', async () => {
  (useQuery as jest.Mock).mockReturnValue({ data: undefined, isError: false });
  (useReciteSession as jest.Mock).mockReturnValue(view(0, { support: 'unavailable' }));
  await show();
  expect(screen.queryByTestId('recite-page-skeleton')).toBeNull();
  expect(screen.getByRole('button', { name: copy.nextUpReviewCta })).toBeTruthy();
});

it('keeps the last page on screen while the next page loads', async () => {
  (useReciteSession as jest.Mock).mockReturnValue(view(3));
  const r = await show();
  expect(screen.getByTestId('recite-page')).toBeTruthy();
  (useQuery as jest.Mock).mockReturnValue({ data: undefined, isError: false });
  (useReciteSession as jest.Mock).mockReturnValue(view(4));
  await r.rerender(
    <SafeAreaProvider initialMetrics={metrics}>
      <ReciteScreen passage={passage} />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId('recite-page')).toBeTruthy();
  expect(screen.queryByTestId('recite-page-skeleton')).toBeNull();
});

it('a peek held while the word is said is not counted, and stops showing', async () => {
  const v = view(2, {}, 'retry');
  (useReciteSession as jest.Mock).mockReturnValue(v);
  const r = await show();
  const peek = screen.getByRole('button', { name: copy.recitePeek });
  await fireEvent(peek, 'pressIn');
  const next = view(3, { peek: v.peek, toggle: v.toggle, restart: v.restart }, 'retry');
  (useReciteSession as jest.Mock).mockReturnValue(next);
  await r.rerender(
    <SafeAreaProvider initialMetrics={metrics}>
      <ReciteScreen passage={passage} />
    </SafeAreaProvider>,
  );
  await fireEvent(screen.getByRole('button', { name: copy.recitePeek }), 'pressOut');
  expect(v.peek).not.toHaveBeenCalled();
});
