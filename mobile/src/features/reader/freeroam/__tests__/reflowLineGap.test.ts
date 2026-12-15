import { reflowLineGap } from '../FreeroamPage';

describe('reflowLineGap', () => {
  it('stretches a full line to the column', () => {
    // Four words with 30 spare at 40pt: 10 between each, well under the limit.
    expect(reflowLineGap(30, 4, 40, true)).toEqual({ gap: 10, loose: false });
  });

  it('does not open a hole between two words when zoomed in', () => {
    // Two words with 120 spare at 70pt would sit 120 apart; they are centred 49 apart instead.
    const { gap, loose } = reflowLineGap(120, 2, 70, true);
    expect(loose).toBe(true);
    expect(gap).toBeCloseTo(49);
  });

  it('centres a line of one word', () => {
    expect(reflowLineGap(200, 1, 70, true).loose).toBe(true);
  });

  it('keeps the natural gap on a line that is not stretched', () => {
    const { gap, loose } = reflowLineGap(200, 3, 50, false);
    expect(loose).toBe(false);
    expect(gap).toBeCloseTo(14);
  });
});
