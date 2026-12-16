/* eslint-disable @typescript-eslint/no-require-imports */
// Hermes ships Intl.NumberFormat but not Intl.PluralRules, which ICU plurals need. Each polyfill
// loads only when the engine lacks it. The plural rules of a language load when its messages are
// first read (ensurePluralRules), so launch pays for the languages in use, not all of them.
// `pluralData` covers every language in shared/strings/languages.json (zh-Hans/zh-Hant share
// "zh", pt-BR uses "pt"); keep it in step.
import { shouldPolyfill as needsCanonicalLocales } from '@formatjs/intl-getcanonicallocales/should-polyfill.js';
import { shouldPolyfill as needsLocale } from '@formatjs/intl-locale/should-polyfill.js';
import { shouldPolyfill as needsPluralRules } from '@formatjs/intl-pluralrules/should-polyfill.js';

if (needsCanonicalLocales()) require('@formatjs/intl-getcanonicallocales/polyfill.js');
if (needsLocale()) require('@formatjs/intl-locale/polyfill.js');
const polyfilled = needsPluralRules('ar');
if (polyfilled) require('@formatjs/intl-pluralrules/polyfill-force.js');

const pluralData: Record<string, () => void> = {
  ar: () => require('@formatjs/intl-pluralrules/locale-data/ar'),
  bn: () => require('@formatjs/intl-pluralrules/locale-data/bn'),
  ca: () => require('@formatjs/intl-pluralrules/locale-data/ca'),
  cs: () => require('@formatjs/intl-pluralrules/locale-data/cs'),
  da: () => require('@formatjs/intl-pluralrules/locale-data/da'),
  de: () => require('@formatjs/intl-pluralrules/locale-data/de'),
  el: () => require('@formatjs/intl-pluralrules/locale-data/el'),
  en: () => require('@formatjs/intl-pluralrules/locale-data/en'),
  es: () => require('@formatjs/intl-pluralrules/locale-data/es'),
  fa: () => require('@formatjs/intl-pluralrules/locale-data/fa'),
  fi: () => require('@formatjs/intl-pluralrules/locale-data/fi'),
  fr: () => require('@formatjs/intl-pluralrules/locale-data/fr'),
  gu: () => require('@formatjs/intl-pluralrules/locale-data/gu'),
  ha: () => require('@formatjs/intl-pluralrules/locale-data/ha'),
  he: () => require('@formatjs/intl-pluralrules/locale-data/he'),
  hi: () => require('@formatjs/intl-pluralrules/locale-data/hi'),
  hr: () => require('@formatjs/intl-pluralrules/locale-data/hr'),
  hu: () => require('@formatjs/intl-pluralrules/locale-data/hu'),
  id: () => require('@formatjs/intl-pluralrules/locale-data/id'),
  it: () => require('@formatjs/intl-pluralrules/locale-data/it'),
  ja: () => require('@formatjs/intl-pluralrules/locale-data/ja'),
  kn: () => require('@formatjs/intl-pluralrules/locale-data/kn'),
  ko: () => require('@formatjs/intl-pluralrules/locale-data/ko'),
  ml: () => require('@formatjs/intl-pluralrules/locale-data/ml'),
  mr: () => require('@formatjs/intl-pluralrules/locale-data/mr'),
  ms: () => require('@formatjs/intl-pluralrules/locale-data/ms'),
  nb: () => require('@formatjs/intl-pluralrules/locale-data/nb'),
  nl: () => require('@formatjs/intl-pluralrules/locale-data/nl'),
  or: () => require('@formatjs/intl-pluralrules/locale-data/or'),
  pa: () => require('@formatjs/intl-pluralrules/locale-data/pa'),
  pl: () => require('@formatjs/intl-pluralrules/locale-data/pl'),
  ps: () => require('@formatjs/intl-pluralrules/locale-data/ps'),
  pt: () => require('@formatjs/intl-pluralrules/locale-data/pt'),
  'pt-PT': () => require('@formatjs/intl-pluralrules/locale-data/pt-PT'),
  ro: () => require('@formatjs/intl-pluralrules/locale-data/ro'),
  ru: () => require('@formatjs/intl-pluralrules/locale-data/ru'),
  sk: () => require('@formatjs/intl-pluralrules/locale-data/sk'),
  so: () => require('@formatjs/intl-pluralrules/locale-data/so'),
  sv: () => require('@formatjs/intl-pluralrules/locale-data/sv'),
  sw: () => require('@formatjs/intl-pluralrules/locale-data/sw'),
  ta: () => require('@formatjs/intl-pluralrules/locale-data/ta'),
  te: () => require('@formatjs/intl-pluralrules/locale-data/te'),
  th: () => require('@formatjs/intl-pluralrules/locale-data/th'),
  tr: () => require('@formatjs/intl-pluralrules/locale-data/tr'),
  uk: () => require('@formatjs/intl-pluralrules/locale-data/uk'),
  ur: () => require('@formatjs/intl-pluralrules/locale-data/ur'),
  vi: () => require('@formatjs/intl-pluralrules/locale-data/vi'),
  yo: () => require('@formatjs/intl-pluralrules/locale-data/yo'),
  zh: () => require('@formatjs/intl-pluralrules/locale-data/zh'),
};
const loaded = new Set<string>();

/** Loads the plural rules for `code` (an app language code) once. Does nothing where the engine has its own. */
export function ensurePluralRules(code: string): void {
  if (!polyfilled || loaded.has(code)) return;
  loaded.add(code);
  const base = code.split('-')[0];
  (pluralData[code] ?? pluralData[base])?.();
}
