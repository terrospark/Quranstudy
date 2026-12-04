import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { localDate } from '../../../api/dates';
import { cleanSavedPlans, useTodaysPortion, useWeekdayPlan } from '../weekdayPlanStore';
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

describe('damaged saved data', () => {
  it('keeps a valid entry and drops garbage', () => {
    const saved = {
      byLearner: {
        ok: { plan, finished: [0, 2], lastFinishedOn: '2026-03-01' },
        noPlan: { finished: [] },
        nullEntry: null,
        badWeekdays: { plan: { ...plan, weekdays: 'mon' }, finished: [] },
        badNumber: { plan: { ...plan, perDay: 'three' }, finished: [] },
        badMethod: { plan: { ...plan, method: 'nope' }, finished: [] },
        cleaned: { plan: { ...plan, weekdays: [1, 9, 'x', 3] }, finished: [1, -1, 1.5, 'a', null, 4], lastFinishedOn: 7 },
        badFinished: { plan, finished: 'none' },
      },
    };
    const out = cleanSavedPlans(saved);
    expect(Object.keys(out).sort()).toEqual(['badFinished', 'cleaned', 'ok']);
    expect(out.ok).toEqual({ plan, finished: [0, 2], lastFinishedOn: '2026-03-01' });
    expect(out.cleaned?.plan.weekdays).toEqual([1, 3]);
    expect(out.cleaned?.finished).toEqual([1, 4]);
    expect(out.cleaned?.lastFinishedOn).toBeUndefined();
    expect(out.badFinished?.finished).toEqual([]);
  });

  it.each([null, undefined, 'x', 5, [], {}, { byLearner: null }, { byLearner: [] }, { byLearner: 'x' }])(
    'a non-usable byLearner (%p) becomes empty',
    (saved) => {
      expect(cleanSavedPlans(saved)).toEqual({});
    },
  );

  it('rehydrating garbage leaves a working store', async () => {
    await AsyncStorage.setItem('jariya.weekdayPlan', JSON.stringify({ state: { byLearner: null }, version: 0 }));
    await act(async () => {
      await useWeekdayPlan.persist.rehydrate();
    });
    expect(useWeekdayPlan.getState().byLearner).toEqual({});
    useWeekdayPlan.getState().setPlan('L', plan);
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([]);
  });

  it('finishPortion ignores a negative or non-integer index', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    for (const i of [-1, 1.5, NaN]) useWeekdayPlan.getState().finishPortion('L', i);
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([]);
    expect(useWeekdayPlan.getState().byLearner.L?.lastFinishedOn).toBeUndefined();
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
