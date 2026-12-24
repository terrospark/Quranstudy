import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';
import { router } from 'expo-router';
import { useActiveLearnerId } from '../../../api/queries';
import { copy } from '../../../copy';
import { useLearner } from '../../../state/learner';
import { LadderHome } from '../ladder/LadderHome';
import { sayNow, todayPlan } from '../ladder/today';
import { ROUTE, levelRungs } from '../route';
import { useRoute } from '../routeStore';
import { DAY_MS } from '../steady';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../today/HeroBackdrop', () => ({ HeroBackdrop: () => null }));
jest.mock('../../orbits/useSkyMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const all = ROUTE.map((w) => w.id);

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, climbs: {} });
});

describe('todayPlan', () => {
  it('starts at the first rung, then moves to the first one not climbed', () => {
    expect(todayPlan([], [])).toEqual({ next: ROUTE[0], first: true, steady: 0 });
    expect(todayPlan([ROUTE[0].id], [ROUTE[0].id])).toEqual({ next: ROUTE[1], first: false, steady: 1 });
  });

  it('has no next rung at the top', () => {
    expect(todayPlan(all, [])).toEqual({ next: null, first: false, steady: 0 });
  });

  it('ignores ids that are not rungs', () => {
    expect(todayPlan(['gone'], []).first).toBe(true);
  });
});

describe('sayNow', () => {
  it('is nothing before the first sentence rung, then the highest climbed rung', () => {
    expect(sayNow([])).toBeNull();
    expect(sayNow(['b1-01', 'b1-05'])).toBe('b1-05');
  });
});

describe('the ladder on the Learn tab', () => {
  it('offers the first step to a new Learner and lists every level', async () => {
    await render(<LadderHome />);
    expect(screen.getByText(`${copy.ladderFirst} · ${copy.ladderLevel(ROUTE[0].level)}`)).toBeTruthy();
    for (const level of [0, 1, 2, 3]) expect(screen.getByTestId(`ladder-level-${level}`)).toBeTruthy();
    expect(screen.queryByTestId('ladder-steady')).toBeNull();
    expect(screen.queryByTestId('ladder-say')).toBeNull();
    await fireEvent.press(screen.getByTestId('route-next'));
    expect(router.push).toHaveBeenCalledWith(`/practice/grammar-chapter?wp=${ROUTE[0].id}`);
  });

  it('says a level with no chapters is being written, and lists no rungs for it', async () => {
    await render(<LadderHome />);
    for (const level of [0, 1, 2, 3] as const) {
      const text = screen.getByTestId(`ladder-tally-${level}`).props.children;
      if (levelRungs(level).length === 0) expect(text).toBe(copy.ladderComing);
      else expect(text).toBe(copy.ladderLevelTally(0, levelRungs(level).length));
    }
  });

  it('offers steadying when a climbed rung is due, and shows the sentence so far', async () => {
    const then = Date.now() - 2 * DAY_MS;
    useRoute.setState({ done: { L1: ['b1-01'] }, climbs: { L1: { 'b1-01': { at: then, n: 0 } } } });
    await render(<LadderHome />);
    expect(screen.getByText(copy.ladderSteady(1))).toBeTruthy();
    expect(screen.getByTestId('ladder-say')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ladder-steady'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-steady');
  });

  it('at the top says so, and never offers a missing rung', async () => {
    const now = Date.now();
    useRoute.setState({ done: { L1: all }, climbs: { L1: Object.fromEntries(all.map((id) => [id, { at: now, n: 0 }])) } });
    await render(<LadderHome />);
    expect(screen.getByText(copy.ladderTop)).toBeTruthy();
    expect(screen.queryByTestId('route-next')).toBeNull();
  });

  it('with no Learner known still draws, opens the step, and says the place is not kept', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(<LadderHome />);
    expect(screen.getByTestId('ladder-no-learner')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('route-next'));
    expect(router.push).toHaveBeenCalledWith(`/practice/grammar-chapter?wp=${ROUTE[0].id}`);
  });

  it('reads the time again when the app comes back, so a rung climbed yesterday falls due', async () => {
    const listeners: ((state: string) => void)[] = [];
    // Set by hand and put back by hand: the app's own mock must be left as it was for other tests.
    const original = AppState.addEventListener;
    AppState.addEventListener = ((_: string, fn: (state: string) => void) => {
      listeners.push(fn);
      return { remove: jest.fn() };
    }) as never;
    const now = jest.spyOn(Date, 'now');
    const t0 = 1_800_000_000_000;
    now.mockReturnValue(t0);
    useRoute.setState({ done: { L1: ['b1-01'] }, climbs: { L1: { 'b1-01': { at: t0, n: 0 } } } });
    await render(<LadderHome />);
    expect(screen.queryByTestId('ladder-steady')).toBeNull();
    now.mockReturnValue(t0 + DAY_MS + 1);
    await act(async () => listeners.forEach((fn) => fn('background')));
    expect(screen.queryByTestId('ladder-steady')).toBeNull();
    await act(async () => listeners.forEach((fn) => fn('active')));
    expect(screen.getByTestId('ladder-steady')).toBeTruthy();
    now.mockRestore();
    AppState.addEventListener = original;
  });

  it('never shows one Learner the undo of another, so it cannot take their Ground away', async () => {
    const ground = levelRungs(0).map((w) => w.id);
    const t0 = 1_800_000_000_000;
    useRoute.setState({ done: { L2: ground }, climbs: { L2: Object.fromEntries(ground.map((id) => [id, { at: t0, n: 0 }])) } });
    await render(<LadderHome />);
    await fireEvent.press(screen.getByTestId('ladder-can-read'));
    expect(useRoute.getState().done.L1).toEqual(ground);
    expect(screen.getByTestId('ladder-can-read-undo')).toBeTruthy();
    (useActiveLearnerId as jest.Mock).mockReturnValue('L2');
    await screen.rerender(<LadderHome />);
    expect(screen.queryByTestId('ladder-can-read-undo')).toBeNull();
    expect(useRoute.getState().done.L2).toEqual(ground);
    expect(Object.keys(useRoute.getState().climbs.L2)).toEqual(ground);
    // Back with the first Learner, their own undo is still there and works.
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    await screen.rerender(<LadderHome />);
    await fireEvent.press(screen.getByTestId('ladder-can-read-undo'));
    expect(useRoute.getState().done.L1).toEqual([]);
    expect(useRoute.getState().done.L2).toEqual(ground);
  });

  it('offers the way past the letters right under the first card, and moves it down once something is done', async () => {
    const order = () => screen.getAllByTestId(/^(ladder-today|ladder-skip|ladder-climb)$/).map((n) => n.props.testID);
    const view = await render(<LadderHome />);
    expect(order()).toEqual(['ladder-today', 'ladder-skip', 'ladder-climb']);
    expect(screen.getByText(copy.ladderClimb)).toBeTruthy();
    await view.unmount();
    useRoute.setState({ done: { L1: ['g-01'] }, climbs: {} });
    await render(<LadderHome />);
    expect(order()).toEqual(['ladder-today', 'ladder-climb', 'ladder-skip']);
    expect(screen.getByText(copy.ladderGoOn)).toBeTruthy();
  });

  it('keeps the undo where the Learner tapped', async () => {
    await render(<LadderHome />);
    await fireEvent.press(screen.getByTestId('ladder-can-read'));
    const order = screen.getAllByTestId(/^(ladder-today|ladder-can-read-undo|ladder-climb)$/).map((n) => n.props.testID);
    expect(order).toEqual(['ladder-today', 'ladder-can-read-undo', 'ladder-climb']);
  });

  it('says which level the Learner is on to a screen reader, not only with a dot', async () => {
    await render(<LadderHome />);
    expect(screen.getByTestId('ladder-level-head-0').props.accessibilityLabel).toContain(copy.ladderHere);
    expect(screen.getByTestId('ladder-level-head-1').props.accessibilityLabel).not.toContain(copy.ladderHere);
  });

  it('draws the four levels in a row from the Ground, says only the current one, and opens the whole ladder', async () => {
    const ground = levelRungs(0).map((w) => w.id);
    useRoute.setState({ done: { L1: ground }, climbs: {} });
    await render(<LadderHome />);
    expect(screen.getByTestId('ladder-climb')).toBeTruthy();
    // The Ground first, so a row reads onward the way the page's own language does.
    const order = screen.getAllByTestId(/^ladder-level-head-/).map((n) => n.props.testID);
    expect(order).toEqual(['ladder-level-head-0', 'ladder-level-head-1', 'ladder-level-head-2', 'ladder-level-head-3']);
    expect(screen.getByTestId('ladder-here-1')).toBeTruthy();
    expect(screen.getByText(copy.ladderLevelAbout(1))).toBeTruthy();
    expect(screen.queryByText(copy.ladderLevelAbout(2))).toBeNull();
    expect(screen.getByTestId('ladder-tally-0').props.children).toBe(copy.ladderLevelTally(ground.length, ground.length));
    await fireEvent.press(screen.getByTestId('ladder-whole'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar');
  });

  it('puts what it is given between the next step and the ladder, and shows no second list of steps', async () => {
    useRoute.setState({ done: { L1: ['b1-01'] }, climbs: {} });
    await render(<LadderHome doors={<Text testID="doors">doors</Text>} />);
    const order = screen.getAllByTestId(/^(ladder-today|doors|ladder-climb|ladder-say|ladder-whole)$/).map((n) => n.props.testID);
    expect(order).toEqual(['ladder-today', 'doors', 'ladder-climb', 'ladder-say', 'ladder-whole']);
    expect(screen.queryAllByTestId(/^shelf-/)).toHaveLength(0);
  });
});
