import { blend, contrast } from '../contrast';
import { dayBand, palette, type Family } from '../palettes';

const coreFamilies: Family[] = ['limestone', 'night', 'madinahNight'];

describe('Mushaf theme 7:1 contrast rule', () => {
  const themesToTest: { name: string; family: Family; dark: boolean }[] = [
    { name: 'Limestone (Light)', family: 'limestone', dark: false },
    { name: 'Night (Dark)', family: 'night', dark: true },
    { name: 'Madinah Night (Signature)', family: 'madinahNight', dark: true },
  ];

  it.each(themesToTest)('$name: ink and quiet >= 7:1 against both bg and page', ({ family, dark }) => {
    const p = palette(family, dark);
    expect(contrast(p.ink, p.bg)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(p.ink, p.page)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(p.quiet, p.bg)).toBeGreaterThanOrEqual(7.0);
    expect(contrast(p.quiet, p.page)).toBeGreaterThanOrEqual(7.0);
  });

  it('High contrast variants pass >= 7:1 for all text', () => {
    for (const dark of [false, true]) {
      const p = palette('madinahNight', dark, true);
      expect(contrast(p.ink, p.bg)).toBeGreaterThanOrEqual(7.0);
      expect(contrast(p.ink, p.page)).toBeGreaterThanOrEqual(7.0);
      expect(contrast(p.quiet, p.bg)).toBeGreaterThanOrEqual(7.0);
      expect(contrast(p.quiet, p.page)).toBeGreaterThanOrEqual(7.0);
    }
  });
});

describe('palette tokens and roles', () => {
  it.each(coreFamilies)('%s has all required tokens filled', (family) => {
    for (const dark of [false, true]) {
      const p = palette(family, dark);
      expect(typeof p.bg).toBe('string');
      expect(typeof p.page).toBe('string');
      expect(typeof p.ink).toBe('string');
      expect(typeof p.quiet).toBe('string');
      expect(typeof p.madinah).toBe('string');
      expect(typeof p.illumination).toBe('string');
      expect(typeof p.hairline).toBe('string');
      expect(p.buttonInk.length).toBeGreaterThan(0);
      expect(p.buttonFill.length).toBeGreaterThan(0);
    }
  });

  it('Madinah Night has the exact signature values', () => {
    const p = palette('madinahNight', true);
    expect(p.bg).toBe('#0B1A15');
    expect(p.page).toBe('#10241D');
    expect(p.ink).toBe('#EFE7D2');
    expect(p.quiet).toBe('#A9B8AE');
    expect(p.madinah).toBe('#5FC79F');
    expect(p.illumination).toBe('#E2BC62');
    expect(p.hairline).toBe('#1C3A30');
  });

  it('Limestone has the exact spec values', () => {
    const p = palette('limestone', false);
    expect(p.bg).toBe('#ECEEEA');
    expect(p.page).toBe('#FAF6EC');
    expect(p.ink).toBe('#1A1D1B');
    expect(p.madinah).toBe('#1F5A4A');
    expect(p.illumination).toBe('#8A6A26');
    expect(p.hairline).toBe('#D3D7D1');
  });

  it('Night has the exact spec values', () => {
    const p = palette('night', true);
    expect(p.bg).toBe('#101312');
    expect(p.page).toBe('#171A19');
    expect(p.ink).toBe('#EDE9E1');
    expect(p.quiet).toBe('#A7ADA9');
    expect(p.madinah).toBe('#7FBFA8');
    expect(p.illumination).toBe('#D4B26A');
    expect(p.hairline).toBe('#262B29');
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
