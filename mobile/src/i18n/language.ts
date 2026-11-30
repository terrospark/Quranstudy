import { languages, type Language, type LanguageCode } from './generated/catalog';

/** A language appears in the picker once this share of the English strings is translated. */
export const MIN_COVERAGE = 0.9;

export function visibleLanguages(): Language[] {
  return languages.filter((l) => l.code === 'en' || l.coverage >= MIN_COVERAGE);
}

export function isVisible(code: string): code is LanguageCode {
  return visibleLanguages().some((l) => l.code === code);
}

export function isRtl(code: LanguageCode): boolean {
  return languages.find((l) => l.code === code)?.rtl ?? false;
}

/** Machine translated and not yet checked by a native speaker. */
export function isBeta(lang: Language): boolean {
  return !lang.reviewed;
}

const TRADITIONAL = new Set(['HK', 'MO', 'TW']);

/** Our code for one BCP 47 tag, or null when we show nothing close enough. */
function match(tag: string): LanguageCode | null {
  if (isVisible(tag)) return tag;
  const [base, ...rest] = tag.split('-');
  const script = rest.find((p) => p.length === 4);
  const region = rest.find((p) => p.length === 2 || /^\d{3}$/.test(p))?.toUpperCase();
  let candidate: string = base;
  if (base === 'zh') candidate = script === 'Hant' || (!script && region && TRADITIONAL.has(region)) ? 'zh-Hant' : 'zh-Hans';
  else if (base === 'pt') candidate = region === 'BR' ? 'pt-BR' : 'pt-PT';
  return isVisible(candidate) ? candidate : null;
}

/** The first of the device's preferred languages that we show, else English. */
export function resolveDeviceLanguage(locales: { languageTag: string }[]): LanguageCode {
  for (const { languageTag } of locales) {
    const code = match(languageTag);
    if (code) return code;
  }
  return 'en';
}
