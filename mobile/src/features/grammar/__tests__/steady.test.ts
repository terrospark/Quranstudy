import { ROUTE } from '../route';
import { migrateRoute, useRoute } from '../routeStore';
import { DAY_MS, dueAt, dueRungs, steadyQuestions } from '../steady';
import { STEADY_DAYS } from '../steadyDays';

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => 'L1' }));

const T0 = 1_800_000_000_000;
const ids = ROUTE.map((w) => w.id);

beforeEach(() => useRoute.setState({ done: {}, climbs: {} }));

describe('when a rung comes back', () => {
  it('waits 1, 3, 7 then 21 days, then rests', () => {
    expect([...STEADY_DAYS]).toEqual([1, 3, 7, 21]);
    expect(STEADY_DAYS.map((_, n) => (dueAt({ at: T0, n })! - T0) / DAY_MS)).toEqual([1, 3, 7, 21]);
    expect(dueAt({ at: T0, n: 4 })).toBeNull();
  });

  it('is not due before its day and is due on it', () => {
    const climbs = { [ids[0]]: { at: T0, n: 0 } };
    expect(dueRungs(climbs, T0 + DAY_MS - 1)).toEqual([]);
    expect(dueRungs(climbs, T0 + DAY_MS)).toEqual([ids[0]]);
  });

  it('offers at most five, the longest overdue first', () => {
    const climbs = Object.fromEntries(ids.slice(0, 8).map((id, i) => [id, { at: T0 - i * DAY_MS, n: 0 }]));
    const due = dueRungs(climbs, T0 + 2 * DAY_MS);
    expect(due).toEqual([ids[7], ids[6], ids[5], ids[4], ids[3]]);
  });

  it('breaks a tie by the order of the ladder', () => {
    const climbs = Object.fromEntries([ids[3], ids[1], ids[2]].map((id) => [id, { at: T0, n: 0 }]));
    expect(dueRungs(climbs, T0 + DAY_MS)).toEqual([ids[1], ids[2], ids[3]]);
  });

  it('is never due when the clock has gone backwards, a time is broken, or the rung is unknown', () => {
    expect(dueRungs({ [ids[0]]: { at: T0, n: 0 } }, T0 - 30 * DAY_MS)).toEqual([]);
    expect(dueRungs({ [ids[0]]: { at: Number.NaN, n: 0 } }, T0)).toEqual([]);
    expect(dueRungs({ [ids[0]]: { at: T0, n: 9 } }, T0 + 99 * DAY_MS)).toEqual([]);
    expect(dueRungs({ gone: { at: T0, n: 0 } }, T0 + 99 * DAY_MS)).toEqual([]);
  });
});

describe('the store', () => {
  it('starts the first wait when a rung is marked done', () => {
    useRoute.getState().markDone('L1', ids[0], T0);
    expect(useRoute.getState().done.L1).toEqual([ids[0]]);
    expect(useRoute.getState().climbs.L1).toEqual({ [ids[0]]: { at: T0, n: 0 } });
  });

  it('moves a rung steadied right to the next wait, and it is not due again the same day', () => {
    useRoute.getState().markDone('L1', ids[0], T0);
    useRoute.getState().steadied('L1', ids[0], true, T0 + DAY_MS);
    expect(useRoute.getState().climbs.L1[ids[0]]).toEqual({ at: T0 + DAY_MS, n: 1 });
    expect(dueRungs(useRoute.getState().climbs.L1, T0 + DAY_MS + 1000)).toEqual([]);
    expect(dueRungs(useRoute.getState().climbs.L1, T0 + 4 * DAY_MS)).toEqual([ids[0]]);
  });

  it('brings a missed rung back the next day whatever wait it had reached, and keeps that wait', () => {
    for (const n of [0, 1, 2, 3]) {
      useRoute.setState({ done: { L1: [ids[0]] }, climbs: { L1: { [ids[0]]: { at: T0, n } } } });
      const missedAt = T0 + 30 * DAY_MS;
      useRoute.getState().steadied('L1', ids[0], false, missedAt);
      const climbs = useRoute.getState().climbs.L1;
      expect(climbs[ids[0]]).toEqual({ at: missedAt, n, again: true });
      expect(dueRungs(climbs, missedAt + DAY_MS - 1)).toEqual([]);
      expect(dueRungs(climbs, missedAt + DAY_MS)).toEqual([ids[0]]);
    }
  });

  it('after a miss, a right answer moves the rung on from the wait it had reached', () => {
    useRoute.setState({ done: { L1: [ids[0]] }, climbs: { L1: { [ids[0]]: { at: T0, n: 2 } } } });
    useRoute.getState().steadied('L1', ids[0], false, T0 + 7 * DAY_MS);
    useRoute.getState().steadied('L1', ids[0], true, T0 + 8 * DAY_MS);
    const climbs = useRoute.getState().climbs.L1;
    expect(climbs[ids[0]]).toEqual({ at: T0 + 8 * DAY_MS, n: 3 });
    expect(dueRungs(climbs, T0 + 28 * DAY_MS)).toEqual([]);
    expect(dueRungs(climbs, T0 + 29 * DAY_MS)).toEqual([ids[0]]);
  });

  it('rests a rung after four steadyings', () => {
    useRoute.setState({ done: { L1: [ids[0]] }, climbs: { L1: { [ids[0]]: { at: T0, n: 3 } } } });
    useRoute.getState().steadied('L1', ids[0], true, T0 + 21 * DAY_MS);
    useRoute.getState().steadied('L1', ids[0], true, T0 + 99 * DAY_MS);
    expect(useRoute.getState().climbs.L1[ids[0]].n).toBe(4);
    expect(dueRungs(useRoute.getState().climbs.L1, T0 + 999 * DAY_MS)).toEqual([]);
  });

  it('does not steady a rung that was never climbed', () => {
    useRoute.getState().steadied('L1', ids[0], true, T0);
    expect(useRoute.getState().climbs).toEqual({});
  });

  it('takes a done mark off again, with its wait', () => {
    useRoute.getState().markDone('L1', ids[0], T0);
    useRoute.getState().markDone('L1', ids[1], T0);
    useRoute.getState().unmark('L1', [ids[0]]);
    expect(useRoute.getState().done.L1).toEqual([ids[1]]);
    expect(Object.keys(useRoute.getState().climbs.L1)).toEqual([ids[1]]);
  });
});

describe('progress saved before steadying existed', () => {
  it('keeps every done rung and starts each one on its first wait', () => {
    const v1 = { done: { L1: ids.slice(0, 9), L2: [ids[0]] } };
    const next = migrateRoute(v1, 1, T0);
    expect(next.done).toEqual(v1.done);
    expect(Object.keys(next.climbs.L1)).toEqual(ids.slice(0, 9));
    expect(next.climbs.L2[ids[0]]).toEqual({ at: T0, n: 0 });
    expect(dueRungs(next.climbs.L1, T0)).toEqual([]);
    expect(dueRungs(next.climbs.L1, T0 + DAY_MS)).toHaveLength(5);
  });

  it('survives nothing saved, and leaves version 2 alone', () => {
    expect(migrateRoute(undefined, 0, T0)).toEqual({ done: {}, climbs: {} });
    expect(migrateRoute({}, 1, T0)).toEqual({ done: {}, climbs: {} });
    const v2 = { done: { L1: [ids[0]] }, climbs: { L1: { [ids[0]]: { at: 5, n: 3 } } } };
    expect(migrateRoute(v2, 2, T0)).toEqual(v2);
  });
});

describe('the questions', () => {
  it('asks five, one from each of five rungs', () => {
    const qs = steadyQuestions(ids.slice(0, 5), 3);
    expect(qs).toHaveLength(5);
    expect(qs.map((q) => q.rungId)).toEqual(ids.slice(0, 5));
  });

  it('asks five different questions of a single rung', () => {
    const qs = steadyQuestions([ids[0]], 11);
    expect(qs).toHaveLength(5);
    expect(new Set(qs.map((q) => q.drill.id)).size).toBe(5);
  });

  it('asks every rung before any rung twice', () => {
    const qs = steadyQuestions(ids.slice(0, 2), 0);
    expect(qs.map((q) => q.rungId)).toEqual([ids[0], ids[1], ids[0], ids[1], ids[0]]);
    expect(new Set(qs.map((q) => q.drill.id)).size).toBe(5);
  });

  it('changes with the day, and asks nothing of nothing', () => {
    expect(steadyQuestions([ids[0]], 1)[0].drill.id).not.toBe(steadyQuestions([ids[0]], 2)[0].drill.id);
    expect(steadyQuestions([], 1)).toEqual([]);
    expect(steadyQuestions(['gone'], 1)).toEqual([]);
  });

  it('has questions for every rung on the ladder', () => {
    for (const id of ids) expect(steadyQuestions([id], 7).length).toBeGreaterThan(0);
  });
});
