import { contrast } from '../../../../theme/contrast';
import { palette, type Family } from '../../../../theme/palettes';
import { chromePalette } from '../chromePalette';

describe('chromePalette', () => {
  it('takes the app button colour, whatever the Mushaf style', () => {
    expect(chromePalette({ buttonFill: '#6B4FB8', buttonInk: '#FFFFFF' })).toMatchObject({ strip: '#6B4FB8', ink: '#FFFFFF', scheme: 'dark' });
  });

  it('puts a light scheme on a light button with dark ink', () => {
    expect(chromePalette({ buttonFill: '#B9A4F0', buttonInk: '#120E1A' })).toMatchObject({ ink: '#120E1A', scheme: 'light' });
  });

  it('keeps the ink readable on every theme', () => {
    const families: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];
    for (const family of families) {
      for (const dark of [false, true]) {
        const p = chromePalette(palette(family, dark));
        expect(contrast(p.strip, p.ink)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
