// Hermes lacks Intl.PluralRules; jest's Node has it. Force the polyfill path so a wrong
// locale-data path fails here instead of on a phone.
jest.mock('@formatjs/intl-pluralrules/should-polyfill.js', () => ({ shouldPolyfill: () => 'ar' }));

it('loads the forced PluralRules polyfill with Arabic and Hausa data', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../polyfills');
  expect(new Intl.PluralRules('ar').select(3)).toBe('few');
  expect(new Intl.PluralRules('ha').select(1)).toBe('one');
  expect(new Intl.PluralRules('zh').select(2)).toBe('other');
});
