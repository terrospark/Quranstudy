import { ACCENTS } from '../accents';
import { blend, contrast, withAlpha } from '../contrast';
import { enamel } from '../enamel';
import { palette, type Family } from '../palettes';

const families: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];
const variants = families.flatMap((f) => [false, true].flatMap((dark) => [null, ...ACCENTS.map((a) => a.hex)].map((accent) => [f, dark, accent] as const)));
const TEXT = ['ink', 'soft', 'muted', 'accent', 'goldText', 'tealInk', 'flameText', 'error'] as const;

describe.each(variants)('enamel on %s, dark=%s, accent=%s', (family, dark, accent) => {
  const j = palette(family, dark, false, accent);
  const e = enamel(j, 1.6)!;
  const card = blend(j.card, j.bg);
  const reads = (ground: string) => TEXT.filter((role) => contrast(j[role], ground) < 4.5);
  // An accent may leave a text colour a hair under 4.5 on the plain card already; the gloss must not add one.
  const flat = reads(card);

  it('keeps every text colour readable on every part of the card', () => {
    for (const ground of e.fill) expect(reads(ground).filter((r) => !flat.includes(r))).toEqual([]);
  });

  it('keeps every text colour readable on the dial, with and without the crystal and the rays', () => {
    const tint = blend(e.dial.tint, card);
    const glass = blend(withAlpha(e.dial.crystal, e.dial.crystalOpacity), tint);
    for (const ground of [tint, glass]) {
      expect(reads(ground).filter((r) => !flat.includes(r))).toEqual([]);
      expect(reads(blend(withAlpha(e.dial.ray, e.dial.rayOpacity), ground)).filter((r) => !flat.includes(r))).toEqual([]);
    }
  });

  it('keeps every text colour readable on the mild finish too, and still shows its rim', () => {
    const mild = enamel(j, 1.6, true)!;
    for (const ground of mild.fill) expect(reads(ground).filter((r) => !flat.includes(r))).toEqual([]);
    expect(mild.rim[0]).not.toBe(blend(j.cardBorder, card));
    expect(mild.rim[0]).not.toBe(e.rim[0]);
    expect(mild.shadow).toBeNull();
  });

  it('shows: the foot differs from the card and the rim from the plain border', () => {
    expect(e.fill[2]).not.toBe(card);
    expect(e.rim[0]).not.toBe(blend(j.cardBorder, card));
  });
});

it('is off under Increase Contrast and when decoration is off', () => {
  expect(enamel(palette('lapis', false, true), 1)).toBeNull();
  expect(enamel(palette('lapis', false), 0)).toBeNull();
});

it('draws a thin edge: under a point, one point in the Immersive look', () => {
  expect(enamel(palette('lapis', false), 1)!.rimWidth).toBe(0.75);
  expect(enamel(palette('lapis', false), 1.6)!.rimWidth).toBe(1);
});
