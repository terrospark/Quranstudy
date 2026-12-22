import { hijriDateText, hijriMonthYear, longDate } from '../../i18n/calendar';

/**
 * Hijri dates for the Learner card. Uses the device's Umm al-Qura calendar when the JS engine
 * has one, and otherwise the tabular (arithmetical) Islamic calendar, which can differ from the
 * sighted month by a day.
 */
export interface HijriDate {
  year: number;
  /** 1-12. */
  month: number;
  day: number;
}

/** Tabular Islamic calendar (civil epoch, 16 July 622 Julian). */
export function tabularHijri(date: Date): HijriDate {
  const jd = Math.floor(date.getTime() / 86_400_000) + 2_440_588; // Julian day number at UTC noon-ish
  const days = jd - 1_948_440 + 10_632;
  const n = Math.floor((days - 1) / 10_631);
  const z = days - 10_631 * n + 354;
  const j =
    Math.floor((10_985 - z) / 5_316) * Math.floor((50 * z) / 17_719) +
    Math.floor(z / 5_670) * Math.floor((43 * z) / 15_238);
  const zz =
    z - Math.floor((30 - j) / 15) * Math.floor((17_719 * j) / 50) - Math.floor(j / 16) * Math.floor((15_238 * j) / 43) + 29;
  const month = Math.floor((24 * zz) / 709);
  const day = zz - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { year, month, day };
}

/** The device's own Umm al-Qura date, or null when its JS engine cannot give one. */
export function intlHijri(date: Date): HijriDate | null {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    if (!fmt.resolvedOptions().calendar.startsWith('islamic')) return null;
    const parts = fmt.formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const out = { year: get('year'), month: get('month'), day: get('day') };
    return Number.isInteger(out.year) && out.month >= 1 && out.month <= 12 && out.day >= 1 ? out : null;
  } catch {
    return null;
  }
}

export function toHijri(date: Date): HijriDate {
  return intlHijri(date) ?? tabularHijri(date);
}

/** UTC noon of the day a moment falls on where the phone is, so no later step can shift the day. */
function localDay(moment: Date): Date {
  return new Date(Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate(), 12));
}

/** "14 Jumada al-Ula 1448 AH", in the interface language, for the phone's own day. */
export function formatHijri(moment: Date): string {
  return hijriDateText(toHijri(localDay(moment)));
}

/** "Jumada al-Ula 1448", the chip for the current month. */
export function hijriMonthLabel(moment: Date): string {
  const h = toHijri(localDay(moment));
  return hijriMonthYear(h.month, h.year);
}

/** "4 March 2025", for the phone's own day. */
export function formatGregorian(moment: Date): string {
  return longDate({ year: moment.getFullYear(), month: moment.getMonth() + 1, day: moment.getDate() });
}
