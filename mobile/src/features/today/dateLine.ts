const OPTIONS: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };

/** "Friday 27 November" in the given language, or null when that language cannot format a date. */
function weekdayDate(date: Date, locale: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat(locale, OPTIONS).formatToParts(date);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const [weekday, day, month] = [part('weekday'), part('day'), part('month')];
    return weekday && day && month ? `${weekday} ${day} ${month}` : null;
  } catch {
    return null;
  }
}

/**
 * The line that opens Today: the weekday date, then the Hijri date as the prayer card already
 * formats it. Without a Hijri date the weekday date stands alone.
 */
export function dateLine(date: Date, hijriFormatted: string | null, locale: string): string {
  const gregorian = weekdayDate(date, locale) ?? weekdayDate(date, 'en') ?? '';
  const hijri = hijriFormatted?.trim();
  return hijri ? `${gregorian}, ${hijri}` : gregorian;
}
