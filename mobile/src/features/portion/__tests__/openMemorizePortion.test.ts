import type { DailyPortionSlice, DailyPortionState } from '../../../api/types';
import { router } from '../../../navigation/router';
import { useLearner } from '../../../state/learner';
import { useMethodProgress } from '../../methods/methodProgress';
import { useWeekdayPlan } from '../../methods/weekdayPlanStore';
import { openMemorizePortion, preferredMethod } from '../openMemorizePortion';

jest.mock('../../../navigation/router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const slice = (keys: string[], done: string[] = []): DailyPortionSlice => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});
const state = (memorize: DailyPortionSlice | null): DailyPortionState => ({
  settings: null,
  today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: false } as DailyPortionState['streak'],
  portion: null,
  memorize,
  portionError: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  useLearner.setState({ learnerId: 'l1', lastActive: null });
  useMethodProgress.setState({ byLearner: {} });
  useWeekdayPlan.setState({ byLearner: {} });
});

describe('openMemorizePortion', () => {
  it('opens the method session on the first unticked ayat, marked as a Daily Portion run', () => {
    openMemorizePortion(state(slice(['2:5', '2:6', '2:7', '2:8'], ['2:5'])));
    expect(router.push).toHaveBeenCalledWith('/memorize/method?chapter=2&from=6&to=8&method=threeByThree&daily=1');
  });
  it('uses the method of the weekday plan, then the one in progress', () => {
    useMethodProgress.setState({
      byLearner: { l1: { method: 'counter', portionKey: '2:1-2:1', step: 0, count: 0, updatedOn: '2026-12-20' } },
    });
    expect(preferredMethod('l1')).toBe('counter');
    openMemorizePortion(state(slice(['2:5', '2:6'])));
    expect(router.push).toHaveBeenCalledWith('/memorize/method?chapter=2&from=5&to=5&method=counter&daily=1');
  });
  it('falls back to the Memorize tab when the slice is finished or missing', () => {
    openMemorizePortion(state(slice(['2:5'], ['2:5'])));
    openMemorizePortion(state(null));
    openMemorizePortion(undefined);
    expect((router.push as jest.Mock).mock.calls).toEqual([['/memorize'], ['/memorize'], ['/memorize']]);
  });
});
