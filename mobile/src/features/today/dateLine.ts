import { weekdayDate, withHijri } from '../../i18n/calendar';

/**
 * The line that opens Today: the weekday date, then the Hijri date as the prayer card already
 * formats it. Without a Hijri date the weekday date stands alone.
 */
export function dateLine(date: Date, hijriFormatted: string | null, language: string): string {
  const gregorian = weekdayDate(date.getDay(), date.getMonth() + 1, date.getDate(), language);
  const hijri = hijriFormatted?.trim();
  return hijri ? withHijri(gregorian, hijri, language) : gregorian;
}
