/** The learner's local calendar date as YYYY-MM-DD. */
export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * The calendar date (YYYY-MM-DD) in an IANA time zone. Falls back to the device-local
 * date when the zone is missing, unknown, or Intl cannot format it (RangeError).
 */
export function dateInTimeZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  if (!timeZone) return localDate(now);
  try {
    const out = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
    return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : localDate(now);
  } catch {
    return localDate(now);
  }
}
