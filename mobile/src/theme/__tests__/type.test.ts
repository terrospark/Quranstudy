import { fonts } from '../fonts';
import { brandCanDraw, resolveFont, scale, serifCanDraw, type, typeForAccessibility } from '../type';

// The project has no Node typings, so describe the few calls used here.
const fs = jest.requireActual('fs') as { readdirSync(dir: string): string[] };
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;

describe('type tokens', () => {
  it('registers every bundled family a token resolves to', () => {
    for (const family of Object.values(type)) {
      const resolved = resolveFont(family, false, undefined, { language: 'en' }).fontFamily;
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

  it('bundles the prototype faces, Instrument Sans and Bricolage Grotesque, with their licences', () => {
    for (const k of ['InstrumentSans-Regular', 'InstrumentSans-Medium', 'InstrumentSans-SemiBold', 'InstrumentSans-Bold', 'BricolageGrotesque-Bold']) {
      expect(Object.keys(fonts)).toContain(k);
    }
    const files = fs.readdirSync(path.join(__dirname, '../../../assets/fonts'));
    expect(files).toEqual(expect.arrayContaining(['OFL-InstrumentSans.txt', 'OFL-BricolageGrotesque.txt']));
    expect(files.filter((f) => /(Inter|Fraunces|Sora)/.test(f))).toEqual([]);
  });
});

describe('resolveFont in English', () => {
  it('draws UI families in Instrument Sans, one face per weight', () => {
    expect(resolveFont('Inter-Regular', false, undefined, { language: 'en' })).toEqual({ fontFamily: 'InstrumentSans-Regular' });
    expect(resolveFont('Inter-Medium', false, undefined, { language: 'en' })).toEqual({ fontFamily: 'InstrumentSans-Medium' });
    expect(resolveFont('Inter-SemiBold', false, undefined, { language: 'en' })).toEqual({ fontFamily: 'InstrumentSans-SemiBold' });
  });

  it('draws headings in Bricolage Grotesque Bold', () => {
    expect(resolveFont('Fraunces-SemiBold', false, undefined, { language: 'en' })).toEqual({ fontFamily: 'BricolageGrotesque-Bold' });
    expect(resolveFont('Sora-SemiBold', true, undefined, { language: 'en' })).toEqual({ fontFamily: 'BricolageGrotesque-Bold' });
  });

  it('steps one face heavier for system Bold Text', () => {
    expect(resolveFont('Inter-Regular', true, undefined, { language: 'en' })).toEqual({ fontFamily: 'InstrumentSans-Medium' });
    expect(resolveFont('Inter-SemiBold', true, undefined, { language: 'en' })).toEqual({ fontFamily: 'InstrumentSans-Bold' });
  });

  it("picks the face for the caller's own weight", () => {
    expect(resolveFont('Inter-Regular', false, undefined, { language: 'en', weight: '700' })).toEqual({ fontFamily: 'InstrumentSans-Bold' });
    expect(resolveFont('Inter-Regular', false, undefined, { language: 'en', weight: 'bold' })).toEqual({ fontFamily: 'InstrumentSans-Bold' });
    expect(resolveFont('Inter-SemiBold', false, undefined, { language: 'en', weight: '500' })).toEqual({ fontFamily: 'InstrumentSans-Medium' });
    expect(resolveFont('Inter-Medium', false, undefined, { language: 'en', weight: '300' })).toEqual({ fontFamily: 'InstrumentSans-Regular' });
  });

  it('draws the whole string in the system font when a letter is missing', () => {
    expect(brandCanDraw('Read 7 ayat — “Al-Fatihah” · 1:1–7 → 50%')).toBe(true);
    expect(brandCanDraw('Ka karanta ɗaya')).toBe(false);
    expect(brandCanDraw('اهدنا')).toBe(false);
    expect(resolveFont('Inter-SemiBold', false, 'ɗaya', { language: 'en' })).toEqual({ fontWeight: '600' });
  });

  it('uses the system font for every other language, so a screen never mixes faces', () => {
    expect(resolveFont('Inter-SemiBold', false, 'Karanta', { language: 'ha' })).toEqual({ fontWeight: '600' });
    expect(resolveFont('Fraunces-SemiBold', false, undefined, { language: 'ar' })).toEqual({ fontWeight: '600' });
    expect(resolveFont('CrimsonPro-Regular', false, 'one', { language: 'ha' })).toEqual({ fontFamily: 'CrimsonPro-Regular' });
  });
});

describe('resolveFont outside English', () => {
  it('draws UI families in the system font with a weight', () => {
    expect(resolveFont('Inter-Regular', false, undefined, { language: 'ha' })).toEqual({ fontWeight: '400' });
    expect(resolveFont('Inter-Medium', false, undefined, { language: 'ha' })).toEqual({ fontWeight: '500' });
    expect(resolveFont('Inter-SemiBold', false, undefined, { language: 'ha' })).toEqual({ fontWeight: '600' });
  });

  it('draws old display and Sora headings in the system font, semibold', () => {
    expect(resolveFont('Fraunces-SemiBold', false, undefined, { language: 'ha' })).toEqual({ fontWeight: '600' });
    expect(resolveFont('Sora-SemiBold', false, undefined, { language: 'ha' })).toEqual({ fontWeight: '600' });
  });

  it('steps each UI weight up one for system Bold Text', () => {
    expect(resolveFont('Inter-Regular', true, undefined, { language: 'ha' })).toEqual({ fontWeight: '500' });
    expect(resolveFont('Inter-Medium', true, undefined, { language: 'ha' })).toEqual({ fontWeight: '600' });
    expect(resolveFont('Inter-SemiBold', true, undefined, { language: 'ha' })).toEqual({ fontWeight: '700' });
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
