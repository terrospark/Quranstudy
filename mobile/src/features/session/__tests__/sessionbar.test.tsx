import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId, useDailyPortion } from '../../../api/queries';
import { localDate } from '../../../api/dates';
import { copy } from '../../../copy';
import { useDailySession, type StepKind } from '../../../state/dailySession';
import { useCelebration } from '../../../state/learner';
import { goNext } from '../navigate';
import { SessionBar } from '../SessionBar';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn(), dismissTo: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useDailyPortion: jest.fn() }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const TODAY = localDate();
const ALL: StepKind[] = ['read', 'review', 'root', 'reflect'];
const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>{el}</SafeAreaProvider>
);

const dailyPortion = (done: number, total = 10, completed = false) => ({
  data: {
    settings: { unit: 'ayahs', amount: total },
    today: { completed },
    portion: {
      from: '67:1',
      to: `67:${total}`,
      keys: Array.from({ length: total }, (_, i) => `67:${i + 1}`),
      total,
      done: Array.from({ length: done }, (_, i) => `67:${i + 1}`),
      remaining: total - done,
    },
  },
});
const noGoal = { data: { settings: null, today: { completed: false }, portion: null } };

beforeEach(() => {
  jest.clearAllMocks();
  useDailySession.setState({ byLearner: {} });
  useCelebration.setState({ shown: {} });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useDailyPortion as jest.Mock).mockReturnValue(dailyPortion(6));
});

const start = (kinds: StepKind[] = ALL) => useDailySession.getState().start('L1', TODAY, kinds);
const states = () => useDailySession.getState().sessionFor('L1', TODAY)!.steps.map((s) => s.state);

describe('SessionBar', () => {
  it('shows nothing without a session or on another step', async () => {
    await render(wrap(<SessionBar step="read" />));
    expect(screen.queryByText(/Step 1 of/)).toBeNull();
    start();
    await render(wrap(<SessionBar step="review" />));
    expect(screen.queryByText(/Step/)).toBeNull();
  });

  it('shows nothing for a session from yesterday', async () => {
    useDailySession.getState().start('L1', '2000-01-01', ALL);
    await render(wrap(<SessionBar step="read" />));
    expect(screen.queryByText(/Step/)).toBeNull();
  });

  it('shows the step and how much of the portion is read', async () => {
    start();
    await render(wrap(<SessionBar step="read" />));
    expect(screen.getByText(copy.sessionStep(1, 4, 'Read'))).toBeTruthy();
    expect(screen.getByText('Read 6 of 10')).toBeTruthy();
    expect(screen.queryByText(/^Next/)).toBeNull();
  });

  it('shows Next, and Next goes to the following step with replace', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(dailyPortion(10, 10, true));
    start();
    await render(wrap(<SessionBar step="read" />));
    await fireEvent.press(screen.getByRole('button', { name: 'Next: Review' }));
    expect(states()).toEqual(['done', 'todo', 'todo', 'todo']);
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('a portion already done at start shows Next at once', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(dailyPortion(10, 10, true));
    start(['read', 'reflect']);
    await render(wrap(<SessionBar step="read" />));
    expect(screen.getByRole('button', { name: 'Next: Reflect' })).toBeTruthy();
  });

  it('a day finished by memorizing shows Next on the read step though little was read', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(dailyPortion(0, 10, true));
    start(['read', 'reflect']);
    await render(wrap(<SessionBar step="read" />));
    expect(screen.getByRole('button', { name: 'Next: Reflect' })).toBeTruthy();
  });

  it('with no daily goal Next is there from the start', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(noGoal);
    start();
    await render(wrap(<SessionBar step="read" />));
    expect(screen.getByRole('button', { name: 'Next: Review' })).toBeTruthy();
    expect(screen.queryByText(/^Read \d+ of/)).toBeNull();
  });

  it('Skip marks the step skipped and moves on', async () => {
    start();
    await render(wrap(<SessionBar step="read" />));
    await fireEvent.press(screen.getByRole('button', { name: copy.skip }));
    expect(states()).toEqual(['skipped', 'todo', 'todo', 'todo']);
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('root and reflect have Next from the start; review only moves on by finishing', async () => {
    start(['root', 'reflect']);
    await render(wrap(<SessionBar step="root" />));
    expect(screen.getByRole('button', { name: 'Next: Reflect' })).toBeTruthy();
    useDailySession.setState({ byLearner: {} });
    start(['review', 'reflect']);
    await render(wrap(<SessionBar step="review" />));
    expect(screen.getByText('Step 1 of 2 · Review')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
  });

  it('the last step says Finish', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(noGoal);
    start(['read']);
    await render(wrap(<SessionBar step="read" />));
    expect(screen.getByRole('button', { name: copy.finish })).toBeTruthy();
  });
});

describe('goNext', () => {
  const finished = () => {
    start(['read']);
    useDailySession.getState().complete('L1', 'read');
  };

  it('finishing goes to /done when the goal is met and the celebration is due', async () => {
    finished();
    goNext('L1', TODAY, { readRoute: '/reader/1', goalMet: true });
    expect(router.push).toHaveBeenCalledWith('/done');
  });

  it('otherwise finishing goes to the summary', async () => {
    finished();
    goNext('L1', TODAY, { readRoute: '/reader/1', goalMet: false });
    expect(router.push).toHaveBeenCalledWith('/session/summary');
    jest.clearAllMocks();
    useCelebration.getState().markShown('L1', TODAY);
    goNext('L1', TODAY, { readRoute: '/reader/1', goalMet: true });
    expect(router.push).toHaveBeenCalledWith('/session/summary');
  });

  it('with steps left it goes to the current one', async () => {
    start();
    goNext('L1', TODAY, { readRoute: '/reader/67?verse=7', goalMet: false });
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=7');
  });

  it('does nothing without a session', async () => {
    goNext('L1', TODAY, { readRoute: '/reader/1', goalMet: false });
    expect(router.push).not.toHaveBeenCalled();
  });
});
