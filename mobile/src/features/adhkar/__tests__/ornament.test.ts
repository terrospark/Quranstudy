import { archCap, archPath, beadOf, beadString, MAX_STRING, starPath } from '../ornament';

jest.mock('../../../ui/a11y', () => ({ useA11y: () => ({ reduceMotion: false, reduceTransparency: false }) }));

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('beadString: adhkar as a string of beads', () => {
  it('is a bead a dhikr while they fit', () => {
    expect(beadString(7, 3)).toEqual({ beads: 7, filled: 3 });
    expect(beadString(MAX_STRING, MAX_STRING)).toEqual({ beads: MAX_STRING, filled: MAX_STRING });
    expect(beadString(1, 0)).toEqual({ beads: 1, filled: 0 });
  });

  it('never strings more than the most a line holds', () => {
    for (const total of [25, 33, 100, 267]) {
      for (const done of [0, 1, Math.floor(total / 2), total - 1, total]) {
        const { beads, filled } = beadString(total, done);
        expect(beads).toBe(MAX_STRING);
        expect(filled).toBeGreaterThanOrEqual(0);
        expect(filled).toBeLessThanOrEqual(MAX_STRING);
      }
    }
  });

  it('shows a long part as empty only when nothing is done, and full only when all is', () => {
    expect(beadString(100, 0).filled).toBe(0);
    expect(beadString(100, 1).filled).toBe(1);
    expect(beadString(100, 99).filled).toBe(MAX_STRING - 1);
    expect(beadString(100, 100).filled).toBe(MAX_STRING);
  });

  it('never fills fewer beads as more is done', () => {
    let before = 0;
    for (let done = 0; done <= 61; done++) {
      const { filled } = beadString(61, done);
      expect(filled).toBeGreaterThanOrEqual(before);
      before = filled;
    }
  });

  it('survives counts it should never be given', () => {
    expect(beadString(0, 0)).toEqual({ beads: 0, filled: 0 });
    expect(beadString(-4, 2)).toEqual({ beads: 0, filled: 0 });
    expect(beadString(5, 9)).toEqual({ beads: 5, filled: 5 });
    expect(beadString(5, -1)).toEqual({ beads: 5, filled: 0 });
    expect(beadString(4.9, 2.9)).toEqual({ beads: 4, filled: 2 });
  });
});

describe('beadOf: which bead a dhikr belongs to', () => {
  it('is its own bead in a chapter that fits', () => {
    expect(beadOf(0, 5)).toBe(0);
    expect(beadOf(4, 5)).toBe(4);
    expect(beadOf(MAX_STRING - 1, MAX_STRING)).toBe(MAX_STRING - 1);
  });

  it('shares beads evenly in a long chapter: first to first, last to last, never going back', () => {
    const total = 61;
    expect(beadOf(0, total)).toBe(0);
    expect(beadOf(total - 1, total)).toBe(MAX_STRING - 1);
    const used = new Set<number>();
    let before = 0;
    for (let i = 0; i < total; i++) {
      const b = beadOf(i, total);
      expect(b).toBeGreaterThanOrEqual(before);
      expect(b).toBeLessThan(MAX_STRING);
      used.add(b);
      before = b;
    }
    expect(used.size).toBe(MAX_STRING);
  });
});

describe('the arch and star paths', () => {
  it('draws an arch inside its box, peaked on the centre line, open at the foot', () => {
    const d = archPath(240, 170, 8, 0.56);
    expect(d.startsWith('M8 162 ')).toBe(true);
    expect(d.endsWith('V162')).toBe(true);
    expect(d).toContain(' 120 8 ');
    expect(d).not.toContain('Z');
    expect(d).not.toMatch(/NaN|Infinity/);
    for (const n of numbers(d)) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(240);
    }
  });

  it('draws the arch head alone from foot to foot over the same peak', () => {
    const d = archCap(132, 40, 0.5);
    expect(d.startsWith('M0.5 40 ')).toBe(true);
    expect(d.endsWith(' 131.5 40')).toBe(true);
    expect(d).toContain(' 66 0.5 ');
    expect(d).not.toMatch(/NaN|Infinity/);
  });

  it('draws a closed sixteen-point star around its centre', () => {
    const d = starPath(20, 20, 19);
    expect(d.endsWith('Z')).toBe(true);
    expect(d.split('L')).toHaveLength(16);
    expect(d.startsWith('M20 1 ')).toBe(true);
    for (const n of numbers(d)) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(39);
    }
  });
});
