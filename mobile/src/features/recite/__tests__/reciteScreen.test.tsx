import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useVersesByPage } from '../../../api/queries';
import { copy } from '../../../copy';
import { page3Passage, page3Verses } from '../../../test-utils/page3';
import { REPLAY_MS } from '../reciteMarks';
import { ReciteScreen } from '../ReciteScreen';
import { useRecitedToday } from '../recitedToday';
import { useReciteSession, type ReciteView, type ReciteWordState } from '../useReciteSession';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true), router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useVersesByPage: jest.fn() }));
jest.mock('../../reader/qcfFont', () => ({ useQcfPageFont: jest.fn(() => null) }));
jest.mock('../useReciteSession', () => ({ useReciteSession: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn() } }));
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
  (useVersesByPage as jest.Mock).mockReturnValue({ data: page3Verses });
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
});
