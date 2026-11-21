export type HijriDate = {
  day: number;
  month: string;
  monthNumber: number;
  year: number;
  formatted: string;
  isRamadan: boolean;
};

/** Intl's Umm al-Qura calendar supplies the offline Hijri date; adjustment is clamped to ±1 day. */
export function hijriDate(date: Date, adjustment = 0, locale = 'en'): HijriDate {
  const offset = Math.max(-1, Math.min(1, Math.trunc(adjustment)));
  const adjusted = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + offset, 12));
  const formatter = new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura`, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const numericFormatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    month: 'numeric',
    timeZone: 'UTC',
  });
  const parts = formatter.formatToParts(adjusted);
  const numParts = numericFormatter.formatToParts(adjusted);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const monthNumber = Number(numParts.find((part) => part.type === 'month')?.value) || 0;
  return {
    day,
    month,
    monthNumber,
    year,
    formatted: formatter.format(adjusted),
    isRamadan: monthNumber === 9 || /ramadan/i.test(month),
  };
}
