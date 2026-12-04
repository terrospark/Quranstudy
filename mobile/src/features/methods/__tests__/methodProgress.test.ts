import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from '@testing-library/react-native';

import { localDate } from '../../../api/dates';
import { cleanSavedProgress, portionKey, useMethodProgress } from '../methodProgress';

const KEY = '1:1-1:3';

beforeEach(() => useMethodProgress.setState({ byLearner: {} }));

describe('portionKey', () => {
  it('joins the first and last verse keys', () => {
    expect(portionKey(['1:1', '1:2', '1:3'])).toBe('1:1-1:3');
    expect(portionKey(['2:255'])).toBe('2:255-2:255');
  });
});

describe('method progress', () => {
  it('resume returns zero for a new portion', () => {
    expect(useMethodProgress.getState().resume('L', 'kuttab', KEY)).toEqual({ step: 0, count: 0 });
  });

  it('resume returns the saved step and count', () => {
    useMethodProgress.getState().setCount('L', 'kuttab', KEY, 4, 7);
    expect(useMethodProgress.getState().resume('L', 'kuttab', KEY)).toEqual({ step: 4, count: 7 });
    expect(useMethodProgress.getState().byLearner.L?.updatedOn).toBe(localDate());
  });

  it('a different method or portion starts fresh', () => {
    useMethodProgress.getState().setCount('L', 'kuttab', KEY, 4, 7);
    expect(useMethodProgress.getState().resume('L', 'counter', KEY)).toEqual({ step: 0, count: 0 });
    expect(useMethodProgress.getState().resume('L', 'kuttab', '1:4-1:6')).toEqual({ step: 0, count: 0 });
  });

  it('starting another method or portion replaces the saved one', () => {
    useMethodProgress.getState().setCount('L', 'kuttab', KEY, 4, 7);
    useMethodProgress.getState().setCount('L', 'counter', KEY, 1, 2);
    expect(useMethodProgress.getState().resume('L', 'kuttab', KEY)).toEqual({ step: 0, count: 0 });
    expect(useMethodProgress.getState().resume('L', 'counter', KEY)).toEqual({ step: 1, count: 2 });
  });

  it("finish clears the learner's progress only", () => {
    useMethodProgress.getState().setCount('A', 'kuttab', KEY, 2, 1);
    useMethodProgress.getState().setCount('B', 'kuttab', KEY, 3, 5);
    useMethodProgress.getState().finish('A');
    expect(useMethodProgress.getState().resume('A', 'kuttab', KEY)).toEqual({ step: 0, count: 0 });
    expect(useMethodProgress.getState().resume('B', 'kuttab', KEY)).toEqual({ step: 3, count: 5 });
  });

  it('state survives rehydrate', async () => {
    useMethodProgress.getState().setCount('L', 'threeByThree', KEY, 2, 3);
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    const saved = await AsyncStorage.getItem('jariya.methods');
    expect(saved).not.toBeNull();
    // Emptying the in-memory store also persists, so put the saved copy back before loading it.
    useMethodProgress.setState({ byLearner: {} });
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await AsyncStorage.setItem('jariya.methods', saved!);
    await act(async () => {
      await useMethodProgress.persist.rehydrate();
    });
    expect(useMethodProgress.getState().resume('L', 'threeByThree', KEY)).toEqual({ step: 2, count: 3 });
  });
});

describe('damaged saved data', () => {
  const good = { method: 'kuttab', portionKey: KEY, step: 2, count: 3, updatedOn: '2026-03-01' };

  it('keeps valid entries and drops garbage', () => {
    const out = cleanSavedProgress({
      byLearner: {
        ok: good,
        nullEntry: null,
        badMethod: { ...good, method: 'nope' },
        badStep: { ...good, step: -1 },
        fractionalCount: { ...good, count: 1.5 },
        hugeStep: { ...good, step: 1e9 },
        hugeCount: { ...good, count: 1e9 },
        noKey: { ...good, portionKey: 4 },
        noDate: { ...good, updatedOn: undefined },
        text: 'x',
      },
    });
    expect(out).toEqual({ ok: good });
  });

  it.each([null, undefined, 'x', 5, [], {}, { byLearner: null }, { byLearner: [] }, { byLearner: 'x' }])(
    'a non-usable byLearner (%p) becomes empty',
    (saved) => {
      expect(cleanSavedProgress(saved)).toEqual({});
    },
  );

  it('rehydrating garbage leaves a working store', async () => {
    await AsyncStorage.setItem('jariya.methods', JSON.stringify({ state: { byLearner: { L: 'oops' } }, version: 0 }));
    await act(async () => {
      await useMethodProgress.persist.rehydrate();
    });
    expect(useMethodProgress.getState().resume('L', 'kuttab', KEY)).toEqual({ step: 0, count: 0 });
    useMethodProgress.getState().setCount('L', 'kuttab', KEY, 1, 1);
    expect(useMethodProgress.getState().resume('L', 'kuttab', KEY)).toEqual({ step: 1, count: 1 });
  });
});
