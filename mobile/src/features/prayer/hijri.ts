import { hijriDateText, hijriMonthName } from '../../i18n/calendar';
import { currentLanguage } from '../../i18n/store';
import { toHijri } from '../progress/hijri';

export type HijriDate = {
  day: number;
  month: string;
  monthNumber: number;
  year: number;
  formatted: string;
  isRamadan: boolean;
};

/**
 * The Hijri date, offline: the device's Umm al-Qura calendar, or the tabular one when it has none.
 * The adjustment is clamped to ±1 day; the wording comes from shared/strings.
 */
export function hijriDate(date: Date, adjustment = 0, language: string = currentLanguage()): HijriDate {
  const offset = Math.max(-1, Math.min(1, Math.trunc(adjustment)));
  const adjusted = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + offset, 12));
  const hijri = toHijri(adjusted);
  return {
    day: hijri.day,
    month: hijriMonthName(hijri.month, language),
    monthNumber: hijri.month,
    year: hijri.year,
    formatted: hijriDateText(hijri, language),
    isRamadan: hijri.month === 9,
  };
}
