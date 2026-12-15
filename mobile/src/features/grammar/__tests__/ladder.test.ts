import messages from '../../../i18n/generated/messages/en';
import { LEVELS, ROUTE, levelOf, levelRungs, levelTally, openLevels } from '../route';

/** The ids Level 1 shipped with. Saved progress is keyed by them, so they never change. */
const LEVEL_1_IDS = [
  'b1-01', 'b1-02', 'b1-03', 'b1-04a', 'b1-04b', 'b1-05', 'b1-06', 'b1-07', 'b1-08', 'b1-09', 'b1-10', 'b1-11',
  'b1-12', 'b1-13', 'b1-14', 'b1-15', 'b1-16', 'b1-17', 'b1-18', 'b1-19', 'b1-20', 'b1-21', 'b1-22', 'b1-23',
];

describe('the levels of the Arabic Ladder', () => {
  it('keeps the ids Level 1 shipped with, in the same order', () => {
    expect(levelRungs(1).map((w) => w.id)).toEqual(LEVEL_1_IDS);
  });

  it('puts every rung on exactly one level, and names ids after their level', () => {
    expect(LEVELS.flatMap((l) => levelRungs(l.id))).toEqual([...ROUTE]);
    const prefix = { 0: 'g-', 1: 'b1-', 2: 'b2-', 3: 'b3-' } as const;
    for (const w of ROUTE) expect(w.id.startsWith(prefix[w.level])).toBe(true);
  });

  it('counts a level on its own', () => {
    expect(levelTally(1, ['b1-01', 'b1-02', 'nope'])).toEqual({ done: 2, total: levelRungs(1).length });
  });

  it('stands the Learner on the level of their next rung, and on the last level at the top', () => {
    const first = ROUTE[0];
    expect(levelOf([])).toBe(first.level);
    const open = openLevels();
    expect(levelOf(ROUTE.map((w) => w.id))).toBe(open[open.length - 1].id);
    const belowLevel1 = ROUTE.filter((w) => w.level < 1).map((w) => w.id);
    expect(levelOf(belowLevel1)).toBe(1);
  });

  it('lists only levels that have rungs as open', () => {
    for (const l of openLevels()) expect(levelRungs(l.id).length).toBeGreaterThan(0);
  });
});

describe('the name', () => {
  it('is the Arabic Ladder everywhere a Learner reads, with the course still credited', () => {
    const all = JSON.stringify(messages);
    expect(all).not.toMatch(/Madinah Route|Madinah Book|Book [123]\b/);
    expect(messages.grammarRouteTitle).toBe('Arabic Ladder');
    expect(messages.grammarRouteCredit).toContain('Dr. V. Abdur Rahim');
    expect(messages.grammarRouteCredit).toContain('Not made or endorsed');
  });
});
