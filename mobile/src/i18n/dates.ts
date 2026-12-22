import { shortDate } from './calendar';
import { currentLanguage } from './store';

/**
 * A stored day ("2026-11-18" or a full timestamp) written for a person, in the app's language with
 * Western digits. The calendar day in the string is kept as is; anything unreadable is returned unchanged.
 */
export function readableDate(value: string, language: string = currentLanguage()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return value;
  return shortDate({ year, month, day }, language);
}
