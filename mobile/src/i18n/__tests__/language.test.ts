import { isBeta, isRtl, resolveDeviceLanguage, visibleLanguages } from '../language';

jest.mock('../generated/catalog', () => jest.requireActual('../../test-utils/catalogMock').catalogMock);

const tags = (...t: string[]) => t.map((languageTag) => ({ languageTag }));

describe('resolveDeviceLanguage', () => {
  it.each([
    ['pt-AO', 'pt-PT'],
    ['pt-BR', 'pt-BR'],
    ['es-419', 'es'],
    ['zh-HK', 'zh-Hant'],
    ['zh-TW', 'zh-Hant'],
    ['zh-Hant-MO', 'zh-Hant'],
    ['zh-CN', 'zh-Hans'],
    ['en-NG', 'en'],
    ['ha-Latn-NG', 'ha'],
    ['ar', 'ar'],
  ])('maps %s to %s', (tag, code) => {
    expect(resolveDeviceLanguage(tags(tag))).toBe(code);
  });

  it('falls back to English for a language we do not list', () => {
    expect(resolveDeviceLanguage(tags('xx-YY'))).toBe('en');
    expect(resolveDeviceLanguage([])).toBe('en');
  });

  it('takes the first preferred language that matches', () => {
    expect(resolveDeviceLanguage(tags('fr-CA', 'ar'))).toBe('fr');
    expect(resolveDeviceLanguage(tags('xx', 'ar'))).toBe('ar');
  });

  it('skips a language that is not translated enough to show', () => {
    expect(resolveDeviceLanguage(tags('de-DE', 'fr'))).toBe('fr');
  });
});

describe('languages', () => {
  it('knows which are right to left', () => {
    expect(isRtl('ps')).toBe(true);
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('fr')).toBe(false);
  });

  it('shows English plus languages at 90% coverage or more', () => {
    const codes = visibleLanguages().map((l) => l.code);
    expect(codes[0]).toBe('en');
    expect(codes).toContain('ha');
    expect(codes).not.toContain('de');
  });

  it('marks unreviewed languages as beta', () => {
    const [en, ar] = visibleLanguages();
    expect(isBeta(en)).toBe(false);
    expect(isBeta(ar)).toBe(true);
  });
});
