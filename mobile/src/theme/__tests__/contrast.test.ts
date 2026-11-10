import { blend, contrast } from '../contrast';
import { dayBand, palette, type Family } from '../palettes';

const variants: [Family, boolean][] = [
  ['noor', true],
  ['noor', false],
  ['nightGold', true],
  ['nightGold', false],
  ['sand', true],
  ['sand', false],
];

describe.each(variants)('palette(%s, dark=%s)', (family, dark) => {
  const p = palette(family, dark);
  const textRoles = ['ink', 'soft', 'muted', 'accent'] as const;

  it.each(textRoles)('%s >= 4.5 on bg', (role) => {
    expect(contrast(p[role], p.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(textRoles)('%s >= 4.5 on surface', (role) => {
    expect(contrast(p[role], p.surface)).toBeGreaterThanOrEqual(4.5);
  });
  it('outline >= 3 on bg', () => {
    expect(contrast(p.outline, p.bg)).toBeGreaterThanOrEqual(3);
  });
  it.each(['stream2', 'stream3'] as const)('%s >= 3 on bg', (role) => {
    expect(contrast(p[role], p.bg)).toBeGreaterThanOrEqual(3);
  });
  it('buttonInk >= 4.5 on buttonFill', () => {
    expect(contrast(p.buttonInk, p.buttonFill)).toBeGreaterThanOrEqual(4.5);
  });
});

const NEW_TOKENS = [
  'card',
  'cardBorder',
  'sheet',
  'gold',
  'goldText',
  'goldBadge',
  'goldFaint',
  'sand',
  'tabActive',
  'tabActiveInk',
  'chipOn',
  'teal',
  'tealGraphic',
  'tealInk',
  'tealDeep',
  'tealOutline',
  'flame',
  'flameText',
] as const;

describe('sand', () => {
  it.each([false, true])('sand passes the text and UI contrast pairs in light and dark (dark=%s)', (dark) => {
    const p = palette('sand', dark);
    const fails: string[] = [];
    const check = (fg: string, bg: string, min: number, name: string) => {
      const r = contrast(fg, bg);
      if (r < min) fails.push(`${name} ${r.toFixed(2)} < ${min}`);
    };
    const text = ['ink', 'soft', 'muted', 'goldText', 'tealInk', 'accent', 'flameText'] as const;
    for (const role of text) {
      for (const ground of ['bg', 'card', 'sheet'] as const) check(p[role], p[ground], 4.5, `${role} on ${ground}`);
    }
    check(p.buttonInk, p.buttonFill, 4.5, 'buttonInk on buttonFill');
    check(dark ? p.bg : '#FFFFFF', p.teal, 4.5, 'label on teal');
    check('#FFFFFF', p.chipOn, 4.5, 'white on chipOn');
    check(p.chipOn, p.sand, 3, 'chipOn (selected chip) on the sand track');
    check(p.soft, p.sand, 4.5, 'soft on sand');
    check(p.ink, p.sand, 4.5, 'ink on sand');
    for (const role of ['gold', 'tealGraphic', 'outline'] as const) check(p[role], p.bg, 3, `${role} on bg`);
    expect(fails).toEqual([]);
  });

  it.each([false, true])(
    'the goldText capsule ring is 3:1 on the chrome pill and on the capsule; the active ink 4.5:1 on it (dark=%s)',
    (dark) => {
      const p = palette('sand', dark);
      expect(contrast(p.goldText, p.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.goldText, p.tabActive)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.tabActiveInk, p.tabActive)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('every family fills every new token', () => {
    for (const family of ['noor', 'nightGold', 'sand'] as Family[]) {
      for (const dark of [false, true]) {
        const p = palette(family, dark);
        for (const key of NEW_TOKENS) {
          expect(typeof p[key]).toBe('string');
          expect(p[key].length).toBeGreaterThan(0);
        }
        for (const wash of ['practice', 'banner', 'progress', 'reflect'] as const) {
          expect(p.washes[wash].length).toBeGreaterThan(0);
          for (const stop of p.washes[wash]) expect(stop.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('uses the spec values', () => {
    const light = palette('sand', false);
    expect(light.bg).toBe('#FCFBF9');
    expect(light.muted).toBe('#6F5F3A');
    expect(light.goldText).toBe('#8A6510');
    expect(light.teal).toBe('#0A7F84');
    expect(light.flameText).toBe('#8F5A00');
    const dark = palette('sand', true);
    expect(dark.bg).toBe('#14110B');
    expect(dark.card).toBe('#1E1A12');
    expect(dark.sheet).toBe('#1A160E');
    expect(dark.cardBorder).toBe('#302A1D');
    expect(dark.ink).toBe('#F3E9D2');
    expect(dark.soft).toBe('#D8C9A3');
    expect(dark.muted).toBe('#B6A57C');
    expect(dark.goldText).toBe('#E3BE5E');
    expect(dark.teal).toBe('#3CC4C9');
    expect(dark.tealInk).toBe('#7EDAD6');
  });
});

describe('spot values', () => {
  it('matches the spec', () => {
    expect(palette('noor', true).bg).toBe('#0A0C10');
    expect(palette('nightGold', false).accent).toBe('#845A0A');
    expect(palette('noor', false).sky.maghrib).toBe('#F6DCC4');
  });
});

describe('blend / contrast', () => {
  it('composites rgba over opaque', () => {
    expect(blend('rgba(255,255,255,0.5)', '#000000')).toBe('#808080');
    expect(blend('#112233', '#000000')).toBe('#112233');
  });
  it('black on white is 21', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });
});

describe('dayBand', () => {
  const at = (h: number, m: number) => new Date(2026, 0, 1, h, m);
  it('has the right edges', () => {
    expect(dayBand(at(3, 59))).toBe('night');
    expect(dayBand(at(4, 0))).toBe('afterFajr');
    expect(dayBand(at(10, 59))).toBe('afterFajr');
    expect(dayBand(at(11, 0))).toBe('midday');
    expect(dayBand(at(16, 0))).toBe('maghrib');
    expect(dayBand(at(20, 0))).toBe('night');
  });
});

describe('glassShadow', () => {
  it('is blur 26 at y 8 in light and absent in dark', () => {
    expect(palette('noor', false).glassShadow).toEqual({
      color: 'rgba(13,17,23,0.10)',
      blur: 26,
      y: 8,
    });
    expect(palette('nightGold', true).glassShadow).toBeNull();
  });
});
