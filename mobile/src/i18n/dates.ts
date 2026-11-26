import { currentLanguage } from './store';

/**
 * A stored day ("2026-11-18" or a full timestamp) written for a person, in the app's language with
 * Western digits. The calendar day in the string is kept as is; anything unreadable is returned unchanged.
 */
export function readableDate(value: string, language: string = currentLanguage()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  try {
    return new Intl.DateTimeFormat(`${language}-u-nu-latn`, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(day);
  } catch {
    return value;
  }
}
