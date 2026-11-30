import { beads, segments, STRAND_WIDTH } from '../khatmahStrand';

const juz = (done: number, partial = 0) => Array.from({ length: 30 }, (_, i) => (i < done ? 1 : i === done ? partial : 0));

describe('khatmah strand', () => {
  it('lays 30 beads right to left, as the mushaf reads, with a larger bead every ten juz', () => {
    const b = beads(juz(0));
    expect(b).toHaveLength(30);
    expect(b[0].x).toBeGreaterThan(b[29].x);
    expect(b[0].x).toBeLessThanOrEqual(STRAND_WIDTH);
    expect(b.filter((x) => x.marker).map((x) => b.indexOf(x))).toEqual([9, 19, 29]);
    expect(b[9].r).toBeGreaterThan(b[8].r);
  });

  it('carries each juz progress onto its bead and segment', () => {
    const b = beads(juz(2, 0.5));
    expect(b.map((x) => x.v).slice(0, 4)).toEqual([1, 1, 0.5, 0]);
    const s = segments(juz(2, 0.5));
    expect(s[0].fillWidth).toBeCloseTo(s[0].width);
    expect(s[2].fillWidth).toBeCloseTo(s[2].width / 2);
    expect(s[3].fillWidth).toBe(0);
    // A half-read juz fills from its right edge, toward the next juz.
    expect(s[2].fillX + s[2].fillWidth).toBeCloseTo(s[2].x + s[2].width);
  });
});
