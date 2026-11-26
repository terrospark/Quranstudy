import { fonts } from '../fonts';
import { resolveFont, scale, serifCanDraw, type, typeForAccessibility } from '../type';

// The project has no Node typings, so describe the few calls used here.
const fs = jest.requireActual('fs') as { readdirSync(dir: string): string[] };
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;

describe('type tokens', () => {
  it('registers every bundled family a token resolves to', () => {
    for (const family of Object.values(type)) {
      const resolved = resolveFont(family, false).fontFamily;
      if (resolved) expect(Object.keys(fonts)).toContain(resolved);
    }
  });

  it('keeps the Arabic families registered', () => {
    for (const k of ['AmiriQuran', 'NotoKufiArabic-Regular']) {
      expect(Object.keys(fonts)).toContain(k);
    }
  });

  it('has three heading sizes', () => {
    expect(scale).toEqual({ title: 28, heading: 20, subheading: 17, body: 17, small: 14, caption: 12 });
    expect(Object.isFrozen(type)).toBe(true);
    expect(Object.isFrozen(scale)).toBe(true);
  });

  it('ships an OFL licence file for the reading serif', () => {
    const files = fs.readdirSync(path.join(__dirname, '../../../assets/fonts'));
    expect(files).toContain('OFL-CrimsonPro.txt');
  });

  it('bundles no UI sans or heading serif; the system font draws those', () => {
    expect(Object.keys(fonts).filter((k) => /^(Inter|Fraunces|Sora)/.test(k))).toEqual([]);
    const files = fs.readdirSync(path.join(__dirname, '../../../assets/fonts'));
    expect(files.filter((f) => /(Inter|Fraunces|Sora)/.test(f))).toEqual([]);
  });
});

describe('resolveFont', () => {
  it('draws UI families in the system font with a weight', () => {
    expect(resolveFont('Inter-Regular', false)).toEqual({ fontWeight: '400' });
    expect(resolveFont('Inter-Medium', false)).toEqual({ fontWeight: '500' });
    expect(resolveFont('Inter-SemiBold', false)).toEqual({ fontWeight: '600' });
  });

  it('draws old display and Sora headings in the system font, semibold', () => {
    expect(resolveFont('Fraunces-SemiBold', false)).toEqual({ fontWeight: '600' });
    expect(resolveFont('Sora-SemiBold', false)).toEqual({ fontWeight: '600' });
  });

  it('steps each UI weight up one for system Bold Text', () => {
    expect(resolveFont('Inter-Regular', true)).toEqual({ fontWeight: '500' });
    expect(resolveFont('Inter-Medium', true)).toEqual({ fontWeight: '600' });
    expect(resolveFont('Inter-SemiBold', true)).toEqual({ fontWeight: '700' });
  });

  it('keeps the reading serif and the Arabic faces as bundled families', () => {
    expect(resolveFont('CrimsonPro-Regular', false)).toEqual({ fontFamily: 'CrimsonPro-Regular' });
    expect(resolveFont('CrimsonPro-Regular', true)).toEqual({ fontFamily: 'CrimsonPro-SemiBold' });
    expect(resolveFont('AmiriQuran', true)).toEqual({ fontFamily: 'AmiriQuran' });
  });

  it('returns nothing for no family', () => {
    expect(resolveFont(undefined, false)).toEqual({});
  });

  it('leaves UI tokens as logical names under Bold Text so the weight steps up once, at the seam', () => {
    const bold = typeForAccessibility(true);
    expect(bold.ui).toBe('Inter-Regular');
    expect(bold.reading).toBe('CrimsonPro-SemiBold');
  });
});

describe('serif fallback', () => {
  it('serif draws English and Turkish, not Hausa hooked letters or Arabic', () => {
    expect(serifCanDraw('Guide us to the straight path — “Âmin”')).toBe(true);
    expect(serifCanDraw('Doğru yola ilet')).toBe(true);
    expect(serifCanDraw('Ka shiryar da mu ga hanya madaidaiciya, ɗa ƙ')).toBe(false);
    expect(serifCanDraw('اهدنا الصراط')).toBe(false);
  });
  it('resolveFont swaps the serif for the system font when the text does not fit', () => {
    expect(resolveFont('CrimsonPro-Regular', false, 'ɗaya')).toEqual({ fontWeight: '400' });
    expect(resolveFont('CrimsonPro-SemiBold', false, 'ɗaya')).toEqual({ fontWeight: '600' });
    expect(resolveFont('CrimsonPro-Regular', true, 'ɗaya')).toEqual({ fontWeight: '500' });
    expect(resolveFont('CrimsonPro-Regular', false, 'one')).toEqual({ fontFamily: 'CrimsonPro-Regular' });
    expect(resolveFont('AmiriQuran', false, 'ɗaya')).toEqual({ fontFamily: 'AmiriQuran' });
  });
});
