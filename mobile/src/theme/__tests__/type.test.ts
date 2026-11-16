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

  it('keeps the existing families registered', () => {
    for (const k of ['Sora-SemiBold', 'Inter-Regular', 'AmiriQuran', 'NotoKufiArabic-Regular']) {
      expect(Object.keys(fonts)).toContain(k);
    }
  });

  it('has the exact family names and scale', () => {
    expect(type).toEqual({
      display: 'Fraunces-SemiBold',
      inter: 'Inter-Regular',
      interMedium: 'Inter-Medium',
      interSemiBold: 'Inter-SemiBold',
      ui: 'Figtree-Regular',
      uiMedium: 'Figtree-Medium',
      uiSemiBold: 'Figtree-SemiBold',
      reading: 'CrimsonPro-Regular',
      readingBold: 'CrimsonPro-SemiBold',
    });
    expect(scale).toEqual({ title: 32, heading: 22, body: 17, small: 14, caption: 12 });
    expect(Object.isFrozen(type)).toBe(true);
    expect(Object.isFrozen(scale)).toBe(true);
  });

  it('ships an OFL licence file for each new family', () => {
    const files = fs.readdirSync(path.join(__dirname, '../../../assets/fonts'));
    for (const f of ['OFL-Fraunces.txt', 'OFL-Figtree.txt', 'OFL-CrimsonPro.txt']) {
      expect(files).toContain(f);
    }
  });
});
