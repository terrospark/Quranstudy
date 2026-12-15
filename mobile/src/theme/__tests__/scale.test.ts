import { radius, size, space, text } from '../scale';

const rule = require('../../../eslint-rules/design-scale.js');

describe('design scale', () => {
  it('is the same list the lint rule enforces', () => {
    expect(rule.FONT_SIZES).toEqual(Object.values(size));
    expect(rule.SPACING).toEqual([0, ...Object.values(space)]);
    // 2 and 4 are for hairline bars and dots, too small to be a named radius.
    expect(rule.RADII).toEqual([0, 2, 4, ...Object.values(radius)]);
  });

  it('pairs every size with a line height that gives smaller text more room', () => {
    expect(Object.keys(text)).toEqual(Object.keys(size));
    const ratios = Object.values(text).map((t) => t.lineHeight / t.fontSize);
    for (const [i, t] of Object.values(text).entries()) expect(t.fontSize).toBe(Object.values(size)[i]);
    expect(ratios[0]).toBeGreaterThan(ratios[ratios.length - 1]);
    for (const r of ratios) {
      expect(r).toBeGreaterThanOrEqual(1.2);
      expect(r).toBeLessThanOrEqual(1.4);
    }
  });
});
