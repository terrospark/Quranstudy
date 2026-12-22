import { blend, contrast } from '../contrast';
import { dayBand, palette, type Family } from '../palettes';

const variants: [Family, boolean][] = [
  ['noor', true],
  ['noor', false],
  ['nightGold', true],
  ['nightGold', false],
  ['paper', true],
  ['paper', false],
  ['lapis', true],
  ['lapis', false],
  ['pearl', true],
  ['pearl', false],
  ['aurora', true],
  ['aurora', false],
  ['solarEclipse', true],
  ['solarEclipse', false],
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
  it('fills the main button with the accent, so every theme has one action colour', () => {
    expect(p.buttonFill).toBe(p.accent);
    expect(p.chipOn).toBe(p.accent);
  });
  it('writes tinted buttons in the accent, not in black', () => {
    expect(p.tintInk).toBe(p.accent);
  });
  it('keeps secondary text stronger than tertiary text', () => {
    expect(contrast(p.soft, p.bg)).toBeGreaterThan(contrast(p.muted, p.bg));
  });
  it.each(['goldText', 'flameText', 'tealInk', 'error', 'muted'] as const)('%s >= 4.5 on a card', (role) => {
    expect(contrast(p[role], blend(p.card, p.bg))).toBeGreaterThanOrEqual(4.5);
  });
  it('tintInk >= 4.5 on tintFill, and the tint is opaque', () => {
    expect(p.tintFill).toMatch(/^#[0-9A-F]{6}$/i);
    expect(contrast(p.tintInk, p.tintFill)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(['gold', 'teal', 'rose'] as const)('the %s sign on a taught word >= 4.5 on its bead, the page and a card', (sign) => {
    const { mark, seat } = p.signs[sign];
    for (const ground of [seat, p.bg, blend(p.card, p.bg)]) expect(contrast(mark, ground)).toBeGreaterThanOrEqual(4.5);
  });
  it('keeps the sign colours apart when the Learner picks an accent', () => {
    expect(palette(family, dark, false, '#2E7D32').signs).toEqual(p.signs);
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
  'track',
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

describe('paper contrast', () => {
  it.each([
    { dark: false, highContrast: false },
    { dark: true, highContrast: false },
    { dark: false, highContrast: true },
    { dark: true, highContrast: true },
  ])('text and controls pass in dark=$dark highContrast=$highContrast', ({ dark, highContrast }) => {
    const p = palette('paper', dark, highContrast);
    const textRoles = [p.ink, p.soft, p.muted, p.accent];
    const textSurfaces = [p.bg, p.card, p.sheet, p.surface];
    for (const foreground of textRoles) {
      for (const background of textSurfaces) {
        expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(p.buttonInk, p.buttonFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.outline, p.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.tabActiveInk, p.tabActive)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.accent, p.bg)).toBeGreaterThanOrEqual(3);
  });

  it('every family fills every new token', () => {
    for (const family of ['noor', 'nightGold', 'paper', 'lapis'] as Family[]) {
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

  it('uses the Ink & Paper spec values', () => {
    const light = palette('paper', false);
    expect(light.bg).toBe('#F5F2EA');
    expect(light.card).toBe('#FBF9F4');
    expect(light.ink).toBe('#14202D');
    expect(light.soft).toBe('#4A5666');
    expect(light.cardBorder).toBe('#DCD6C8');
    expect(light.accent).toBe('#2F5D8C');
    expect(light.buttonInk).toBe('#FFFFFF');
    const dark = palette('paper', true);
    expect(dark.bg).toBe('#0E141B');
    expect(dark.card).toBe('#161E27');
    expect(dark.ink).toBe('#E9E4D8');
    expect(dark.soft).toBe('#A3AEBB');
    expect(dark.cardBorder).toBe('#2A3441');
    expect(dark.accent).toBe('#8DB8EA');
  });
});

describe('lapis', () => {
  it('uses the prototype values', () => {
    const light = palette('lapis', false);
    expect(light.bg).toBe('#F4F2EC');
    expect(light.card).toBe('#FFFFFF');
    expect(light.ink).toBe('#141A33');
    expect(light.muted).toBe('#565C76');
    expect(light.cardBorder).toBe('#DDDEE7');
    expect(light.accent).toBe('#23389A');
    expect(light.gold).toBe('#C8922A');
    expect(light.goldFaint).toBe('#F7E9C4');
    const dark = palette('lapis', true);
    expect(dark.bg).toBe('#0D1230');
    expect(dark.card).toBe('#171D45');
    expect(dark.ink).toBe('#F1F2F8');
    expect(dark.muted).toBe('#B3B8D1');
    expect(dark.cardBorder).toBe('#2F3768');
    expect(dark.accent).toBe('#9DAEFF');
    expect(dark.gold).toBe('#E0B458');
  });
  it.each([false, true])('passes text contrast with Increase Contrast on (dark=%s)', (dark) => {
    const p = palette('lapis', dark, true);
    for (const fg of [p.ink, p.soft, p.muted, p.accent]) {
      for (const bg of [p.bg, p.card, p.sheet, p.surface]) {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(p.tabActiveInk, p.tabActive)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(
    (['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'] as Family[]).flatMap((f) => [[f, false], [f, true]] as [Family, boolean][]),
  )('passes text and selected-tab contrast with Increase Contrast on (%s, dark=%s)', (family, dark) => {
    const p = palette(family, dark, true);
    for (const fg of [p.ink, p.soft, p.muted, p.accent]) {
      for (const bg of [p.bg, p.card, p.sheet, p.surface]) {
        expect(contrast(fg, blend(bg, p.bg))).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const under of [p.bg, p.surface]) {
      expect(contrast(p.tabActiveInk, blend(p.tabActive, under))).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('falls back to lapis for an unknown family', () => {
    expect(palette('sand' as never, false).family).toBe('lapis');
  });
});

describe('spot values', () => {
  it('matches the spec', () => {
    expect(palette('noor', true).bg).toBe('#0A0C10');
    expect(palette('nightGold', false).accent).toBe('#7C5409');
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
