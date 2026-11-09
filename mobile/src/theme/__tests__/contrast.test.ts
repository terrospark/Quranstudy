import { blend, contrast } from '../contrast';
import { dayBand, palette, type Family } from '../palettes';

const variants: [Family, boolean][] = [
  ['noor', true],
  ['noor', false],
  ['nightGold', true],
  ['nightGold', false],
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
