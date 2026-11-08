/** Calendar-date helpers on 'YYYY-MM-DD' strings (no time zones involved). */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + n));
  return t.toISOString().slice(0, 10);
}

export function isValidDate(date: string): boolean {
  if (!ISO_DATE.test(date)) return false;
  return addDays(date, 0) === date;
}

/** Today's date in an IANA time zone, e.g. 'Africa/Lagos'. */
export function localToday(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
