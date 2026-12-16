// Hermes lacks Intl.PluralRules; jest's Node has it. Force the polyfill path so a wrong
// locale-data path fails here instead of on a phone.
import { languages } from '../generated/catalog';

jest.mock('@formatjs/intl-pluralrules/should-polyfill.js', () => ({ shouldPolyfill: () => 'ar' }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const load = () => require('../polyfills') as typeof import('../polyfills');
type Polyfilled = typeof Intl.PluralRules & { localeData: Record<string, unknown> };

it('loads the plural rules of a language when it is first asked for, and no other', () => {
  const { ensurePluralRules } = load();
  const data = () => Object.keys((Intl.PluralRules as Polyfilled).localeData);
  expect(data()).toEqual([]);
  ensurePluralRules('ar');
  ensurePluralRules('ar');
  expect(data()).toContain('ar');
  expect(data()).not.toContain('en');
  expect(data()).not.toContain('ha');
  expect(new Intl.PluralRules('ar').select(3)).toBe('few');
  ensurePluralRules('ha');
  expect(new Intl.PluralRules('ha').select(1)).toBe('one');
});

it('has plural rules for every language the app offers', () => {
  const { ensurePluralRules } = load();
  for (const { code } of languages) {
    ensurePluralRules(code);
    const base = code === 'pt-PT' ? code : code.split('-')[0];
    expect(Intl.PluralRules.supportedLocalesOf([base])).toEqual([base]);
  }
  expect(new Intl.PluralRules('zh-Hans').select(2)).toBe('other');
});

it('counts in the right plural form through the message formatter', () => {
  load();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { formatMessage } = require('../format') as typeof import('../format');
  expect(formatMessage('ar', 'daysCount', { n: 3 })).not.toBe(formatMessage('ar', 'daysCount', { n: 11 }));
});
