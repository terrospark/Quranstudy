import type { MessageKey } from './generated/catalog';
import { formatMessage } from './format';
import type { LanguageCode } from './generated/catalog';
import { currentLanguage } from './store';

/**
 * Month, weekday and duration words from shared/strings. The JS engine's own calendar data is not
 * used for wording: some phones have none for Arabic or Hausa. Digits are Western in every language.
 */
const say = (language: string, key: string, params?: Record<string, string | number>) =>
  formatMessage(language as LanguageCode, `calendar.${key}` as MessageKey, params);

/** Year, 1-12 month and day of a calendar date, already in the zone it should be read in. */
export interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

/** "March"; month is 1-12. */
export const monthName = (month: number, language: string = currentLanguage()) => say(language, `months.${month - 1}`);

/** "Mar"; Arabic has no short form and uses the full name. */
export const monthShort = (month: number, language: string = currentLanguage()) => say(language, `monthsShort.${month - 1}`);

/** "Ramadan"; month is 1-12. */
export const hijriMonthName = (month: number, language: string = currentLanguage()) => say(language, `hijriMonths.${month - 1}`);

/** "Friday"; weekday is 0-6 from Sunday, as Date gives it. */
export const weekdayName = (weekday: number, language: string = currentLanguage()) =>
  formatMessage(language as LanguageCode, `dailyAyah.weekday.${weekday}` as MessageKey);

/** "Fri". */
export const weekdayShortName = (weekday: number, language: string = currentLanguage()) =>
  formatMessage(language as LanguageCode, 'weekdayShort', { day: String(weekday) });

/** "F". */
export const weekdayLetter = (weekday: number, language: string = currentLanguage()) => say(language, `weekdaysNarrow.${weekday}`);

/** "14 Rajab 1448 AH". */
export const hijriDateText = ({ year, month, day }: CalendarDay, language: string = currentLanguage()) =>
  say(language, 'hijriDate', { day, month: hijriMonthName(month, language), year: String(year) });

/** "Rajab 1448". */
export const hijriMonthYear = (month: number, year: number, language: string = currentLanguage()) =>
  say(language, 'monthYear', { month: hijriMonthName(month, language), year: String(year) });

/** "March 2025". */
export const monthYear = (month: number, year: number, language: string = currentLanguage()) =>
  say(language, 'monthYear', { month: monthName(month, language), year: String(year) });

/** "4 March 2025". */
export const longDate = ({ year, month, day }: CalendarDay, language: string = currentLanguage()) =>
  say(language, 'dayMonthYear', { day, month: monthName(month, language), year: String(year) });

/** "Mar 4, 2025". */
export const shortDate = ({ year, month, day }: CalendarDay, language: string = currentLanguage()) =>
  say(language, 'shortDate', { day, month: monthShort(month, language), year: String(year) });

/** "4 Mar". */
export const dayMonth = (month: number, day: number, language: string = currentLanguage()) =>
  say(language, 'dayMonth', { day, month: monthShort(month, language) });

/** "Friday 27 November". */
export const weekdayDate = (weekday: number, month: number, day: number, language: string = currentLanguage()) =>
  say(language, 'weekdayDate', { weekday: weekdayName(weekday, language), day, month: monthName(month, language) });

/** "Friday 27 November, 14 Rajab 1448 AH". */
export const withHijri = (date: string, hijri: string, language: string = currentLanguage()) => say(language, 'withHijri', { date, hijri });

/** The word a 12-hour clock carries: "AM" or "PM". */
export const dayPeriod = (afternoon: boolean, language: string = currentLanguage()) => say(language, afternoon ? 'pm' : 'am');

/** "16h 30m", or "45m" under an hour. */
export const hoursAndMinutes = (hours: number, minutes: number, language: string = currentLanguage()) =>
  hours > 0 ? say(language, 'hoursMinutes', { h: hours, m: minutes }) : say(language, 'minutesOnly', { m: minutes });

/** "894.7k" or "1.3m", from a number already cut to one decimal. */
export const compactNumber = (n: string, unit: 'thousand' | 'million', language: string = currentLanguage()) =>
  say(language, unit === 'thousand' ? 'compactThousand' : 'compactMillion', { n });
