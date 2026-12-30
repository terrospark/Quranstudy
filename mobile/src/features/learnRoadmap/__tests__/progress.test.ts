import { ROUTE } from '../../grammar/route';
import { useRoute } from '../../grammar/routeStore';
import { RULES } from '../rules';
import { NO_MATCH, RUNG_RULE_IDS, RUNG_RULES, ruleIdForTitle } from '../rungMap';
import { milestoneFor, ruleTally, seedFromRoute, unmatchedRungs, wordsLearned } from '../progress';
import { seedLearnerFromRoute, useRoadmap } from '../progressStore';
import { UNIT_IDS } from '../levels';

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => 'L1' }));

const T0 = 1_800_000_000_000;
const DAY = 86_400_000;
// Three chapters teach Pointing nouns: b1-01, b1-02 and b1-07.
const POINTING = ['b1-01', 'b1-02', 'b1-07'];

beforeEach(() => {
  useRoute.setState({ done: {}, climbs: {} });
  useRoadmap.setState({ unitsDone: {}, rulesDone: {}, climbs: {}, wordState: {}, seeded: {} });
});

describe('the rung map', () => {
  it('puts every chapter in exactly one of the map or the no-match list', () => {
    expect(unmatchedRungs(ROUTE.map((w) => w.id))).toEqual([]);
  });

  it('only names chapters that exist', () => {
    const real = new Set(ROUTE.map((w) => w.id));
    for (const id of [...Object.keys(RUNG_RULES), ...NO_MATCH]) expect(real.has(id)).toBe(true);
  });

  it('points only at rules that exist', () => {
    const real = new Set(RULES.map((r) => r.id));
    for (const ids of Object.values(RUNG_RULE_IDS)) for (const id of ids) expect(real.has(id)).toBe(true);
    expect(() => ruleIdForTitle('No such rule')).toThrow();
  });

  it('gives every mapped chapter at least one rule', () => {
    for (const ids of Object.values(RUNG_RULE_IDS)) expect(ids.length).toBeGreaterThan(0);
  });
});

describe('seeding from the old Ladder', () => {
  const pointing = ruleIdForTitle('Pointing nouns');
  const pronouns = ruleIdForTitle('Pronouns');

  it('marks a rule done only when every chapter that teaches it is done', () => {
    const partial = seedFromRoute(POINTING.slice(0, 2), {});
    expect(partial.rulesDone).not.toContain(pointing);
    const full = seedFromRoute(POINTING, {});
    expect(full.rulesDone).toContain(pointing);
  });

  it('gives a rule a climb only when all its chapters have one, lowest n and earliest at', () => {
    const climbs = {
      'b1-01': { at: T0 + DAY, n: 2 },
      'b1-02': { at: T0 + DAY, n: 2 },
      'b1-07': { at: T0, n: 1, again: true },
    };
    const out = seedFromRoute(POINTING, climbs);
    expect(out.climbs[pointing]).toEqual({ at: T0, n: 1, again: true });
  });

  it('leaves a done rule with no climb when a chapter was skipped', () => {
    const out = seedFromRoute(POINTING, { 'b1-01': { at: T0, n: 0 } });
    expect(out.rulesDone).toContain(pointing);
    expect(out.climbs[pointing]).toBeUndefined();
  });

  it('ignores chapters with no match and the rules they never touch', () => {
    const out = seedFromRoute(['g-01', 'b1-21'], {});
    expect(out).toEqual({ rulesDone: [], climbs: {} });
  });

  it('needs every one of a rule’s chapters, across several units', () => {
    const pronounRungs = ['b1-04a', 'b1-12', 'b1-14', 'b3-27'];
    expect(seedFromRoute([...pronounRungs], {}).rulesDone).not.toContain(pronouns);
    expect(seedFromRoute([...pronounRungs, 'b1-04b'], {}).rulesDone).toContain(pronouns);
  });
});

describe('seedLearnerFromRoute', () => {
  const pointing = ruleIdForTitle('Pointing nouns');

  it('carries progress over once, and a second run changes nothing', () => {
    useRoute.setState({ done: { L1: POINTING }, climbs: { L1: Object.fromEntries(POINTING.map((r) => [r, { at: T0, n: 0 }])) } });
    expect(seedLearnerFromRoute('L1')).toBe(true);
    const first = useRoadmap.getState();
    expect(first.rulesDone.L1).toContain(pointing);
    expect(first.climbs.L1[pointing]).toEqual({ at: T0, n: 0 });

    expect(seedLearnerFromRoute('L1')).toBe(false);
    expect(useRoadmap.getState().rulesDone).toEqual(first.rulesDone);
  });

  it('keeps newer roadmap progress over the old data', () => {
    useRoute.setState({ done: { L1: POINTING }, climbs: { L1: Object.fromEntries(POINTING.map((r) => [r, { at: T0, n: 0 }])) } });
    useRoadmap.setState({ rulesDone: { L1: [pointing] }, climbs: { L1: {} } });
    seedLearnerFromRoute('L1');
    expect(useRoadmap.getState().climbs.L1[pointing]).toBeUndefined();
  });

  it('finishes a Ground unit from the old Ladder, and only once', () => {
    useRoute.setState({ done: { L1: ['g-01', 'g-02', 'b1-01'] }, climbs: {} });
    seedLearnerFromRoute('L1');
    expect(useRoadmap.getState().unitsDone.L1).toEqual(['g-01', 'g-02']);
    useRoadmap.getState().markUnitDone('L1', 'g-03');
    useRoadmap.getState().markUnitDone('L1', 'g-03');
    expect(useRoadmap.getState().unitsDone.L1).toEqual(['g-01', 'g-02', 'g-03']);
  });

  it('keeps two Learners apart', () => {
    useRoute.setState({ done: { L1: POINTING, L2: [] }, climbs: {} });
    seedLearnerFromRoute('L1');
    seedLearnerFromRoute('L2');
    expect(useRoadmap.getState().rulesDone.L1).toContain(pointing);
    expect(useRoadmap.getState().rulesDone.L2).toEqual([]);
  });

  it('waits until both stores have loaded', () => {
    useRoute.setState({ done: { L1: POINTING }, climbs: {} });
    const spy = jest.spyOn(useRoute.persist, 'hasHydrated').mockReturnValue(false);
    expect(seedLearnerFromRoute('L1')).toBe(false);
    expect(useRoadmap.getState().seeded).toEqual({});
    spy.mockRestore();
    expect(seedLearnerFromRoute('L1')).toBe(true);
  });

  it('does nothing for no Learner', () => {
    expect(seedLearnerFromRoute(null)).toBe(false);
    expect(useRoadmap.getState().seeded).toEqual({});
  });

  it('leaves the old Ladder store unchanged', () => {
    const done = { L1: POINTING };
    useRoute.setState({ done, climbs: {} });
    seedLearnerFromRoute('L1');
    expect(useRoute.getState().done).toEqual(done);
  });
});

describe('unit completion', () => {
  it('keeps each Learner’s finished units apart', () => {
    useRoadmap.getState().markUnitDone('L1', 'g-01');
    useRoadmap.getState().markUnitDone('L2', 'g-05');
    expect(useRoadmap.getState().unitsDone).toEqual({ L1: ['g-01'], L2: ['g-05'] });
  });

  it('only ever counts Level 1 units from the Ground', () => {
    expect(UNIT_IDS.length).toBe(10);
    expect(UNIT_IDS.every((id) => id.startsWith('g-'))).toBe(true);
  });
});

describe('counts', () => {
  it('counts done rules and words without repeats', () => {
    expect(ruleTally(['r001', 'r001', 'r002'], RULES.length)).toEqual({ done: 2, total: 110 });
    expect(wordsLearned({ a: {}, b: {} })).toBe(2);
    expect(wordsLearned({})).toBe(0);
  });

  it('reaches each word milestone exactly at its number', () => {
    expect(milestoneFor(0)).toBe(0);
    expect(milestoneFor(1)).toBe(1);
    expect(milestoneFor(149)).toBe(1);
    expect(milestoneFor(150)).toBe(150);
    expect(milestoneFor(499)).toBe(150);
    expect(milestoneFor(500)).toBe(500);
    expect(milestoneFor(1000)).toBe(1000);
    expect(milestoneFor(2499)).toBe(1000);
    expect(milestoneFor(2500)).toBe(2500);
  });
});
