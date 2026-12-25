import { ACCENTS } from '../accents';
import { contrast } from '../contrast';
import { colourGap } from '../dye';
import { brightest, doneLink, graceLink, lacquer, mix, streakGround } from '../lacquer';
import { palette, type Family } from '../palettes';

const families: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];
const variants = families.flatMap((f) => [false, true].flatMap((dark) => [null, ...ACCENTS.map((a) => a.hex)].map((accent) => [f, dark, accent] as const)));

describe.each(variants)('lacquer on %s, dark=%s, accent=%s', (family, dark, accent) => {
  it.each([true, false])('keeps its words and its gold readable from the brightest gloss to the foot (gloss %s)', (gloss) => {
    const l = lacquer(palette(family, dark, false, accent), gloss);
    for (const ground of [brightest(l.ground, l.glossy), ...l.fill]) {
      for (const role of ['paper', 'soft', 'metal'] as const) expect([role, contrast(l[role], ground) >= 4.5]).toEqual([role, true]);
    }
    for (const gold of l.flap) expect(contrast(l.onFlap, gold)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the streak card readable: solid stops, its words and the band on each of them', () => {
    const j = palette(family, dark, false, accent);
    for (const stop of streakGround(j)) {
      expect(stop).toMatch(/^#[0-9a-f]{6}$/i);
      for (const [role, min] of [['soft', 4.5], ['ink', 4.5], ['goldText', 3]] as const) {
        expect([role, stop, contrast(j[role], stop) >= min]).toEqual([role, stop, true]);
      }
    }
  });

  it('keeps the lozenge of a grace day clear on both halves of its link', () => {
    const { upper, lower, mark } = graceLink(palette(family, dark, false, accent));
    for (const half of [upper, lower]) expect(contrast(mark, half)).toBeGreaterThanOrEqual(3);
  });

  it('is one flat ground with stronger text under Increase Contrast', () => {
    const l = lacquer(palette(family, dark, true, accent), true);
    expect(l.glossy).toBe(false);
    expect(new Set(l.fill).size).toBe(1);
    expect(contrast(l.paper, l.ground)).toBeGreaterThanOrEqual(7);
    expect(contrast(l.metal, l.ground)).toBeGreaterThanOrEqual(7);
  });
});

it.each(families)('tells a grace day from the days done when the ornament matches the colour (%s)', (family) => {
  for (const colour of [null, ...ACCENTS.map((a) => a.hex), '#FFFF00', '#000000', '#FFFFFF', '#808080']) {
    for (const dark of [false, true]) {
      const j = palette(family, dark, false, colour, 'same');
      const { upper, lower, mark } = graceLink(j);
      for (const half of [upper, lower]) expect({ colour, dark, ok: contrast(mark, half) >= 3 }).toEqual({ colour, dark, ok: true });
      expect({ colour, dark, gap: colourGap(upper, dark ? doneLink(j) : j.gold) >= 0.06 }).toEqual({ colour, dark, gap: true });
    }
  }
});

it('mixes a translucent colour at its own strength', () => {
  expect(mix('#FFFFFF', 'rgba(0,0,0,0.5)', 1).toLowerCase()).toBe(mix('#FFFFFF', '#000000', 0.5).toLowerCase());
});

describe('a theme whose wash is its own gold', () => {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const gilded = [['nightGold', false], ['nightGold', true], ['paper', true]] as const;

  it.each(gilded)('takes the night of the theme for its cover, not gold darkened to brown (%s, dark=%s)', (family, dark) => {
    for (const highContrast of [false, true]) {
      const [r, , b] = channels(lacquer(palette(family, dark, highContrast), true).ground);
      expect(b).toBeGreaterThan(r);
    }
  });

  it.each(gilded)('still wears an accent the Learner picked (%s, dark=%s)', (family, dark) => {
    const garnet = ACCENTS.find((a) => a.id === 'garnet')!.hex;
    const [r, , b] = channels(lacquer(palette(family, dark, false, garnet), true).ground);
    expect(r).toBeGreaterThan(b);
  });
});
