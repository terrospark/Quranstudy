import { RULE_COUNTS, RULES } from '../rules';

describe('roadmap grammar rules', () => {
  it('has the 110 rules of the roadmap in four blocks', () => {
    expect(RULES).toHaveLength(110);
    expect(RULE_COUNTS).toEqual({ basic: 27, case: 43, sarf: 27, last: 13 });
  });

  it('numbers rules 1 to 110 in order with unique ids', () => {
    expect(RULES.map((r) => r.number)).toEqual(Array.from({ length: 110 }, (_, i) => i + 1));
    expect(new Set(RULES.map((r) => r.id)).size).toBe(110);
    expect(RULES[0].id).toBe('r001');
    expect(RULES[109].id).toBe('r110');
  });

  it('keeps each block in the roadmap order', () => {
    const blocks = RULES.map((r) => r.block);
    const runs = blocks.filter((b, i) => i === 0 || blocks[i - 1] !== b);
    expect(runs).toEqual(['basic', 'case', 'sarf', 'last']);
  });

  it('has no empty titles and no titles repeated within a block', () => {
    for (const r of RULES) expect(r.title.trim().length).toBeGreaterThan(0);
    const titles = RULES.map((r) => r.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('starts every rule unproofed, so no Arabic is shipped unchecked', () => {
    expect(RULES.every((r) => r.proofed === false)).toBe(true);
  });
});
