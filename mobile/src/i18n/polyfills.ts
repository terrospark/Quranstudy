/* eslint-disable @typescript-eslint/no-require-imports */
// Hermes ships Intl.NumberFormat but not Intl.PluralRules, which ICU plurals need. Each polyfill
// loads only when the engine lacks it. Locale data covers every language in
// shared/strings/languages.json (zh-Hans/zh-Hant share "zh", pt-BR uses "pt"); keep it in step.
import { shouldPolyfill as needsCanonicalLocales } from '@formatjs/intl-getcanonicallocales/should-polyfill.js';
import { shouldPolyfill as needsLocale } from '@formatjs/intl-locale/should-polyfill.js';
import { shouldPolyfill as needsPluralRules } from '@formatjs/intl-pluralrules/should-polyfill.js';

if (needsCanonicalLocales()) require('@formatjs/intl-getcanonicallocales/polyfill.js');
if (needsLocale()) require('@formatjs/intl-locale/polyfill.js');
if (needsPluralRules('ar')) {
  require('@formatjs/intl-pluralrules/polyfill-force.js');
  require('@formatjs/intl-pluralrules/locale-data/ar');
  require('@formatjs/intl-pluralrules/locale-data/bn');
  require('@formatjs/intl-pluralrules/locale-data/ca');
  require('@formatjs/intl-pluralrules/locale-data/cs');
  require('@formatjs/intl-pluralrules/locale-data/da');
  require('@formatjs/intl-pluralrules/locale-data/de');
  require('@formatjs/intl-pluralrules/locale-data/el');
  require('@formatjs/intl-pluralrules/locale-data/en');
  require('@formatjs/intl-pluralrules/locale-data/es');
  require('@formatjs/intl-pluralrules/locale-data/fa');
  require('@formatjs/intl-pluralrules/locale-data/fi');
  require('@formatjs/intl-pluralrules/locale-data/fr');
  require('@formatjs/intl-pluralrules/locale-data/gu');
  require('@formatjs/intl-pluralrules/locale-data/ha');
  require('@formatjs/intl-pluralrules/locale-data/he');
  require('@formatjs/intl-pluralrules/locale-data/hi');
  require('@formatjs/intl-pluralrules/locale-data/hr');
  require('@formatjs/intl-pluralrules/locale-data/hu');
  require('@formatjs/intl-pluralrules/locale-data/id');
  require('@formatjs/intl-pluralrules/locale-data/it');
  require('@formatjs/intl-pluralrules/locale-data/ja');
  require('@formatjs/intl-pluralrules/locale-data/kn');
  require('@formatjs/intl-pluralrules/locale-data/ko');
  require('@formatjs/intl-pluralrules/locale-data/ml');
  require('@formatjs/intl-pluralrules/locale-data/mr');
  require('@formatjs/intl-pluralrules/locale-data/ms');
  require('@formatjs/intl-pluralrules/locale-data/nb');
  require('@formatjs/intl-pluralrules/locale-data/nl');
  require('@formatjs/intl-pluralrules/locale-data/or');
  require('@formatjs/intl-pluralrules/locale-data/pa');
  require('@formatjs/intl-pluralrules/locale-data/pl');
  require('@formatjs/intl-pluralrules/locale-data/ps');
  require('@formatjs/intl-pluralrules/locale-data/pt');
  require('@formatjs/intl-pluralrules/locale-data/pt-PT');
  require('@formatjs/intl-pluralrules/locale-data/ro');
  require('@formatjs/intl-pluralrules/locale-data/ru');
  require('@formatjs/intl-pluralrules/locale-data/sk');
  require('@formatjs/intl-pluralrules/locale-data/so');
  require('@formatjs/intl-pluralrules/locale-data/sv');
  require('@formatjs/intl-pluralrules/locale-data/sw');
  require('@formatjs/intl-pluralrules/locale-data/ta');
  require('@formatjs/intl-pluralrules/locale-data/te');
  require('@formatjs/intl-pluralrules/locale-data/th');
  require('@formatjs/intl-pluralrules/locale-data/tr');
  require('@formatjs/intl-pluralrules/locale-data/uk');
  require('@formatjs/intl-pluralrules/locale-data/ur');
  require('@formatjs/intl-pluralrules/locale-data/vi');
  require('@formatjs/intl-pluralrules/locale-data/yo');
  require('@formatjs/intl-pluralrules/locale-data/zh');
}
