import { formatMessage } from '../format';

jest.mock('../generated/catalog', () => ({
  languages: [
    { code: 'en', name: 'English', nativeName: 'English', rtl: false, reviewed: true, coverage: 1 },
    { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, reviewed: false, coverage: 1 },
    { code: 'fr', name: 'French', nativeName: 'Français', rtl: false, reviewed: false, coverage: 0.5 },
    { code: 'pt-BR', name: 'Portuguese (Brazil)', nativeName: 'Português (Brasil)', rtl: false, reviewed: false, coverage: 0.5 },
  ],
  loaders: {
    en: () => ({
      days: '{n, plural, one {# day} other {# days}}',
      onlyInEnglish: 'Only in English',
      broken: 'Read {n, plural, one {# ayah} other {# ayat}}',
      count: '{n, number} ayat',
      hello: 'Hello {name}',
    }),
    ar: () => ({
      days: '{n, plural, zero {zero} one {one} two {two} few {few #} many {many #} other {other #}}',
      count: '{n, number} آية',
    }),
    fr: () => ({ broken: '{n, plural, one {', hello: 'Bonjour {name}' }),
    'pt-BR': () => ({}),
  },
}));

describe('formatMessage', () => {
  it.each([
    [0, 'zero'],
    [1, 'one'],
    [2, 'two'],
    [3, 'few 3'],
    [11, 'many 11'],
    [100, 'other 100'],
  ])('picks the Arabic plural form for %i', (n, expected) => {
    expect(formatMessage('ar', 'days' as never, { n })).toBe(expected);
  });

  it('falls back to English when the language has no translation', () => {
    expect(formatMessage('fr', 'onlyInEnglish' as never)).toBe('Only in English');
    expect(formatMessage('pt-BR', 'hello' as never, { name: 'Amina' })).toBe('Hello Amina');
  });

  it('uses the translation when there is one', () => {
    expect(formatMessage('fr', 'hello' as never, { name: 'Amina' })).toBe('Bonjour Amina');
  });

  it('falls back to English instead of throwing when a translation is broken', () => {
    expect(formatMessage('fr', 'broken' as never, { n: 2 })).toBe('Read 2 ayat');
  });

  it('writes numbers with Western digits in Arabic', () => {
    const out = formatMessage('ar', 'count' as never, { n: 1234 });
    expect(out).toMatch(/1.?234/);
    expect(out).not.toMatch(/[٠-٩]/);
  });

  it('returns the key itself when no language has it', () => {
    expect(formatMessage('ar', 'nope' as never)).toBe('nope');
  });
});
