import { arcPath, polar } from '../arc';

describe('arcPath', () => {
  it("draws a quarter arc from 12 to 3 o'clock", () => {
    expect(arcPath(50, 50, 40, 0, 90)).toBe('M 50 10 A 40 40 0 0 1 90 50');
  });

  it('handles zero and full sweeps without NaN', () => {
    expect(arcPath(50, 50, 40, 0, 0)).not.toMatch(/NaN/);
    expect(arcPath(50, 50, 40, 0, NaN)).not.toMatch(/NaN/);
    const full = arcPath(50, 50, 40, 225, 400);
    expect(full).not.toMatch(/NaN/);
    expect(full.match(/A /g)).toHaveLength(2);
  });

  it('calculates the reusable 270-degree sweep geometry', () => {
    const c = 110;
    const r = 104;
    const d = arcPath(c, c, r, 225, 270);
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const [sx, sy, , , , , , ex, ey] = nums;
    const k = r * Math.SQRT1_2;
    expect(sx).toBeCloseTo(c - k, 0);
    expect(sy).toBeCloseTo(c + k, 0);
    expect(ex).toBeCloseTo(c + k, 0);
    expect(ey).toBeCloseTo(c + k, 0);
    expect(Math.abs(sx - polar(c, c, r, 225).x)).toBeLessThan(0.5);
    expect(d).toContain('A 104 104 0 1 1');
  });
});
