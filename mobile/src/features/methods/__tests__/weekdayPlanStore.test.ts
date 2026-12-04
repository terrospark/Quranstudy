import { act, renderHook } from '@testing-library/react-native';

import { localDate } from '../../../api/dates';
import { useTodaysPortion, useWeekdayPlan } from '../weekdayPlanStore';
import type { WeekdayPlan } from '../weekdayPlan';

const plan: WeekdayPlan = {
  chapter: 2,
  from: 1,
  to: 9,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  perDay: 3,
  startOn: '2026-01-01',
  method: 'kuttab',
};

beforeEach(() => useWeekdayPlan.setState({ byLearner: {} }));

describe('weekday plan store', () => {
  it('setPlan stores and clears finished', () => {
    const s = useWeekdayPlan.getState();
    s.setPlan('L', plan);
    s.finishPortion('L', 0);
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([0]);
    useWeekdayPlan.getState().setPlan('L', { ...plan, perDay: 2 });
    const entry = useWeekdayPlan.getState().byLearner.L;
    expect(entry?.plan.perDay).toBe(2);
    expect(entry?.finished).toEqual([]);
    expect(entry?.lastFinishedOn).toBeUndefined();
  });

  it('finishPortion twice keeps one entry', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 1);
    useWeekdayPlan.getState().finishPortion('L', 1);
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([1]);
  });

  it('finishPortion records today as lastFinishedOn', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    expect(useWeekdayPlan.getState().byLearner.L?.lastFinishedOn).toBe(localDate());
  });

  it('finishPortion without a plan does nothing', () => {
    useWeekdayPlan.getState().finishPortion('L', 0);
    expect(useWeekdayPlan.getState().byLearner.L).toBeUndefined();
  });

  it('plans are per learner', () => {
    useWeekdayPlan.getState().setPlan('A', plan);
    useWeekdayPlan.getState().setPlan('B', { ...plan, chapter: 3 });
    useWeekdayPlan.getState().finishPortion('A', 0);
    expect(useWeekdayPlan.getState().byLearner.A?.finished).toEqual([0]);
    expect(useWeekdayPlan.getState().byLearner.B?.finished).toEqual([]);
    useWeekdayPlan.getState().clearPlan('A');
    expect(useWeekdayPlan.getState().byLearner.A).toBeUndefined();
    expect(useWeekdayPlan.getState().byLearner.B?.plan.chapter).toBe(3);
  });
});

describe('useTodaysPortion', () => {
  it("reads today's portion", async () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    const { result } = await renderHook(() => useTodaysPortion('L', '2026-03-02'));
    expect(result.current?.portion?.verseKeys).toEqual(['2:1', '2:2', '2:3']);
    await act(async () => {
      useWeekdayPlan.getState().finishPortion('L', 0);
    });
    expect(result.current?.portion?.verseKeys).toEqual(['2:4', '2:5', '2:6']);
  });

  it('is null without a learner or a plan', async () => {
    expect((await renderHook(() => useTodaysPortion(null, '2026-03-02'))).result.current).toBeNull();
    expect((await renderHook(() => useTodaysPortion('L', '2026-03-02'))).result.current).toBeNull();
  });
});
