import { loomStrips } from '../loom';

const ch = (chapter: number, strength: 'firm' | 'steady' | 'revise' | null, memorized: number, learning = 0) => ({
  chapter, strength, memorized, learning, lastReviewedAt: null,
});
const verses = (c: number) => ({ 1: 7, 112: 4, 111: 5, 113: 5 } as Record<number, number>)[c] ?? 0;

describe('loomStrips', () => {
  it('weaves one strip per surah with anything memorized or in progress, in mushaf order', () => {
    const strips = loomStrips([ch(112, 'firm', 4), ch(1, 'steady', 7), ch(113, null, 0, 0)], verses);
    expect(strips.map((s) => s.chapter)).toEqual([1, 112]);
  });

  it('weaves firm surahs tight and lets surahs to revise come loose', () => {
    const [firm, steady, revise] = loomStrips([ch(1, 'firm', 7), ch(111, 'revise', 5), ch(112, 'steady', 4)], verses)
      .sort((a, b) => b.tightness - a.tightness);
    expect(firm.chapter).toBe(1);
    expect(steady.chapter).toBe(112);
    expect(revise.chapter).toBe(111);
    expect(firm.loose).toBe(false);
    expect(revise.loose).toBe(true);
  });

  it('weaves only as far as the ayat memorized', () => {
    const [s] = loomStrips([ch(1, 'steady', 3, 2)], verses);
    expect(s.woven).toBeCloseTo(3 / 7);
    expect(s.loose).toBe(false);
  });

  it('counts the loose strips', () => {
    expect(loomStrips([ch(1, 'revise', 7), ch(112, 'revise', 4)], verses).filter((s) => s.loose)).toHaveLength(2);
  });
});
