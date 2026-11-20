import { fonts } from '../fonts';
import { scale, type } from '../type';

// The project has no Node typings, so describe the few calls used here.
const fs = jest.requireActual('fs') as { readdirSync(dir: string): string[] };
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;

describe('type tokens', () => {
  it('every family in type.ts is registered in the font map', () => {
    for (const family of Object.values(type)) {
      expect(Object.keys(fonts)).toContain(family);
    }
  });

  it('keeps the core Quran and UI families registered', () => {
    for (const k of ['AmiriQuran', 'UthmanicHafs', 'NotoKufiArabic-Regular', 'Figtree-Regular', 'CrimsonPro-Regular', 'ReemKufi']) {
      expect(Object.keys(fonts)).toContain(k);
    }
  });

  it('has the exact family names and scale per Mushaf spec', () => {
    expect(type.display).toBe('ReemKufi-SemiBold');
    expect(type.ui).toBe('Figtree-Regular');
    expect(type.uiMedium).toBe('Figtree-Medium');
    expect(type.uiSemiBold).toBe('Figtree-SemiBold');
    expect(type.reading).toBe('CrimsonPro-Regular');
    expect(type.readingBold).toBe('CrimsonPro-SemiBold');

    expect(scale).toEqual({
      display: 40,
      title: 40,
      headline: 28,
      heading: 22,
      body: 17,
      small: 15,
      caption: 13,
    });
    expect(Object.isFrozen(type)).toBe(true);
    expect(Object.isFrozen(scale)).toBe(true);
  });

  it('ships an OFL licence file for bundled families', () => {
    const files = fs.readdirSync(path.join(__dirname, '../../../assets/fonts'));
    for (const f of ['OFL-ReemKufi.txt', 'OFL-CrimsonPro.txt', 'OFL-Figtree.txt']) {
      expect(files).toContain(f);
    }
  });
});
