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
  it('setPlan stores a first plan with nothing finished', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    expect(useWeekdayPlan.getState().byLearner.L).toEqual({ plan, finished: [] });
  });

  it('changing only the weekdays keeps what was finished and when', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    useWeekdayPlan.getState().setPlan('L', { ...plan, weekdays: [1, 3] });
    const entry = useWeekdayPlan.getState().byLearner.L;
    expect(entry?.plan.weekdays).toEqual([1, 3]);
    expect(entry?.finished).toEqual([0]);
    expect(entry?.lastFinishedOn).toBe(localDate());
  });

  it('carries progress by ayat when ayat a day changes', () => {
    // 2:1-9 by 3: portions 1-3, 4-6, 7-9; the first two are done.
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    useWeekdayPlan.getState().finishPortion('L', 1);
    // By 2: 1-2, 3-4, 5-6, 7-8, 9. Done ayat are 1-6, so the first three are done; 3-4 and 5-6 lie inside.
    useWeekdayPlan.getState().setPlan('L', { ...plan, perDay: 2 });
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([0, 1, 2]);
    // By 4: 1-4, 5-8, 9. Ayat 7-8 are not done, so only the first is.
    useWeekdayPlan.getState().setPlan('L', { ...plan, perDay: 4 });
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([0]);
  });

  it('carries progress when only the method changes', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    useWeekdayPlan.getState().setPlan('L', { ...plan, method: 'threeByThree' });
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([0]);
  });

  it('a range that no longer holds a done portion whole drops it', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    // Ayat 1-3 were done; the new range 3-9 by 3 is 3-5, 6-8, 9: none lies wholly inside 1-3.
    useWeekdayPlan.getState().setPlan('L', { ...plan, from: 3 });
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([]);
    // Same chapter, so today's "done" stays.
    expect(useWeekdayPlan.getState().byLearner.L?.lastFinishedOn).toBe(localDate());
  });

  it('a shorter range that still holds the done ayat keeps them', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    useWeekdayPlan.getState().setPlan('L', { ...plan, to: 6 });
    expect(useWeekdayPlan.getState().byLearner.L?.finished).toEqual([0]);
  });

  it('another surah starts over', () => {
    useWeekdayPlan.getState().setPlan('L', plan);
    useWeekdayPlan.getState().finishPortion('L', 0);
    useWeekdayPlan.getState().setPlan('L', { ...plan, chapter: 3 });
    const entry = useWeekdayPlan.getState().byLearner.L;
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

  it.each([
    ['chapter 0', { chapter: 0 }],
    ['chapter 115', { chapter: 115 }],
    ['fractional chapter', { chapter: 2.5 }],
    ['from 0', { from: 0 }],
    ['negative from', { from: -3 }],
    ['to before from', { from: 5, to: 4 }],
    ['to past the longest surah', { to: 287 }],
    ['fractional to', { to: 9.5 }],
    ['perDay 0', { perDay: 0 }],
    ['fractional perDay', { perDay: 1.5 }],
    ['huge perDay', { perDay: Infinity }],
  ])('drops a plan with %s', (_name, over) => {
    expect(cleanSavedPlans({ byLearner: { a: { plan: { ...plan, ...over }, finished: [] } } })).toEqual({});
  });

  it('keeps the edges of what is allowed', () => {
    const edge = { ...plan, chapter: 114, from: 1, to: 286, perDay: 1 };
    expect(Object.keys(cleanSavedPlans({ byLearner: { a: { plan: edge, finished: [] } } }))).toEqual(['a']);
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
