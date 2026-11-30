import type { DailyPortionSlice } from '../../../api/types';
import { currentStep, isFinished, useDailySession } from '../../../state/dailySession';
import { resetSignedOutState } from '../../../state/reset';
import { buildSteps, readStart, routeFor } from '../steps';

jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../audio/player', () => ({
  usePlayer: { getState: () => ({ stop: jest.fn() }) },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const TODAY = '2026-11-10';
const kinds = ['read', 'review', 'root', 'reflect'] as const;

beforeEach(() => useDailySession.setState({ byLearner: {} }));

describe('buildSteps', () => {
  it('builds read, review, root, reflect and drops empty ones', () => {
    expect(buildSteps({ dueCount: 3, rootsAvailable: true })).toEqual([...kinds]);
    expect(buildSteps({ dueCount: 0, rootsAvailable: true })).toEqual(['read', 'root', 'reflect']);
    expect(buildSteps({ dueCount: 2, rootsAvailable: false })).toEqual(['read', 'review', 'reflect']);
  });
});

describe('daily session store', () => {
  it('start, complete, skip move the current step; finished when none todo', () => {
    const s = useDailySession.getState();
    s.start('a', TODAY, [...kinds]);
    expect(currentStep(s.sessionFor('a', TODAY)!)).toEqual({ kind: 'read', index: 0 });
    useDailySession.getState().complete('a', 'read');
    useDailySession.getState().skip('a', 'review');
    expect(currentStep(useDailySession.getState().sessionFor('a', TODAY)!)).toEqual({ kind: 'root', index: 2 });
    useDailySession.getState().complete('a', 'root');
    expect(isFinished(useDailySession.getState().sessionFor('a', TODAY)!)).toBe(false);
    useDailySession.getState().complete('a', 'reflect');
    const done = useDailySession.getState().sessionFor('a', TODAY)!;
    expect(isFinished(done)).toBe(true);
    expect(currentStep(done)).toBeNull();
    expect(done.steps.map((x) => x.state)).toEqual(['done', 'skipped', 'done', 'done']);
  });

  it('a session from another date counts as none', () => {
    useDailySession.getState().start('a', '2026-11-09', [...kinds]);
    expect(useDailySession.getState().sessionFor('a', TODAY)).toBeNull();
    expect(useDailySession.getState().sessionFor(null, TODAY)).toBeNull();
  });

  it('starting again on a new day replaces yesterday', () => {
    useDailySession.getState().start('a', '2026-11-09', ['read']);
    useDailySession.getState().start('a', TODAY, ['read', 'reflect']);
    expect(useDailySession.getState().sessionFor('a', TODAY)!.steps).toHaveLength(2);
  });

  it('keeps each learner separate', () => {
    useDailySession.getState().start('a', TODAY, [...kinds]);
    useDailySession.getState().start('b', TODAY, ['read']);
    useDailySession.getState().complete('a', 'read');
    expect(useDailySession.getState().sessionFor('b', TODAY)!.steps[0]!.state).toBe('todo');
  });

  it('completing a step that is not in the session changes nothing', () => {
    useDailySession.getState().start('a', TODAY, ['read']);
    useDailySession.getState().complete('a', 'review');
    expect(useDailySession.getState().sessionFor('a', TODAY)!.steps.map((x) => x.state)).toEqual(['todo']);
  });

  it('sign-out clears sessions', () => {
    useDailySession.getState().start('a', TODAY, [...kinds]);
    resetSignedOutState();
    expect(useDailySession.getState().byLearner).toEqual({});
  });
});

const portion = (keys: string[], done: string[]): DailyPortionSlice => ({
  from: keys[0]!,
  to: keys[keys.length - 1]!,
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});

describe('readStart', () => {
  it('picks the first open portion ayah', () => {
    expect(readStart(portion(['67:1', '67:2', '67:3'], ['67:1']), null)).toBe('/reader/67?verse=2');
  });
  it('picks the first key when everything is done', () => {
    expect(readStart(portion(['67:1', '67:2'], ['67:1', '67:2']), '/reader/2?verse=9')).toBe('/reader/67?verse=1');
  });
  it('falls back to the Continue position, then to Al-Fatiha', () => {
    expect(readStart(null, '/reader/2?verse=9')).toBe('/reader/2?verse=9');
    expect(readStart(null, null)).toBe('/reader/1');
  });
});

describe('routeFor', () => {
  it('maps each step', () => {
    expect(routeFor('read', '/reader/67?verse=2')).toBe('/reader/67?verse=2');
    expect(routeFor('review', 'x')).toBe('/review');
    expect(routeFor('root', 'x')).toBe('/session/root');
    expect(routeFor('reflect', 'x')).toBe('/session/reflect');
  });
});
