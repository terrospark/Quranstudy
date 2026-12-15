import { fireEvent, render, screen } from '@testing-library/react-native';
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
});
