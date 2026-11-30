import { MUSHAF_STYLE_IDS, getMushafStyle } from '../../mushafStyles';
import { SOFT_GOLD, chromePalette } from '../chromePalette';

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('chromePalette', () => {
  it('gives each Mushaf style its own bar colour', () => {
    expect(chromePalette(getMushafStyle('green')).strip).toBe('#0B7A5B');
    expect(chromePalette(getMushafStyle('cyan')).strip).toBe('#D1386F');
    expect(chromePalette(getMushafStyle('warm')).strip).toBe(SOFT_GOLD);
    expect(chromePalette(getMushafStyle('night')).strip).toBe(SOFT_GOLD);
  });

  it('keeps the ink readable on every bar', () => {
    for (const id of MUSHAF_STYLE_IDS) {
      const { strip, ink } = chromePalette(getMushafStyle(id));
      expect(contrast(strip, ink)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('puts dark ink and a light scheme on the gold bars', () => {
    expect(chromePalette(getMushafStyle('night'))).toMatchObject({ ink: '#1A140E', scheme: 'light' });
    expect(chromePalette(getMushafStyle('green'))).toMatchObject({ ink: '#FFFFFF', scheme: 'dark' });
  });
});
