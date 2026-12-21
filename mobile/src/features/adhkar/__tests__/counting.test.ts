import { atMilestone, isCompact } from '../counting';
import { counterState } from '../logic';

describe('isCompact', () => {
  it('is only for a dhikr said once, in one step', () => {
    expect(isCompact([1])).toBe(true);
    expect(isCompact([3])).toBe(false);
    expect(isCompact([3, 1])).toBe(false);
    expect(isCompact([1, 1])).toBe(false);
    expect(isCompact([100])).toBe(false);
  });
});

describe('atMilestone', () => {
  const at = (steps: number[], taps: number) => atMilestone(counterState(steps, taps));

  it('ticks at each multiple of 33 in a count of 100, but not at the end', () => {
    const ticks = Array.from({ length: 100 }, (_, i) => i + 1).filter((n) => at([100], n));
    expect(ticks).toEqual([33, 66, 99]);
  });

  it('ticks at 33 of 66, not at its end', () => {
    const ticks = Array.from({ length: 66 }, (_, i) => i + 1).filter((n) => at([66], n));
    expect(ticks).toEqual([33]);
  });

  it('leaves shorter counts and stepped counts to their own step ticks', () => {
    expect(Array.from({ length: 99 }, (_, i) => i + 1).some((n) => at([33, 33, 33], n))).toBe(false);
    expect(Array.from({ length: 65 }, (_, i) => i + 1).some((n) => at([65], n))).toBe(false);
    expect(at([3, 7], 2)).toBe(false);
  });
});
