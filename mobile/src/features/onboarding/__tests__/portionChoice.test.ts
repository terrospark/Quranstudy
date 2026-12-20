import { clampPortion, PORTION_MAX, PORTION_START, stepPortion } from '../portionChoice';

describe('portionChoice with juz', () => {
  it('allows 1 to 30 juz, starting at 1 and stepping by 1', () => {
    expect(PORTION_MAX.juz).toBe(30);
    expect(PORTION_START.juz).toBe(1);
    expect(clampPortion('juz', 99)).toBe(30);
    expect(clampPortion('juz', 0)).toBe(1);
    expect(stepPortion({ unit: 'juz', amount: 1 }, 1)).toEqual({ unit: 'juz', amount: 2 });
    expect(stepPortion({ unit: 'juz', amount: 30 }, 1)).toEqual({ unit: 'juz', amount: 30 });
  });
});
