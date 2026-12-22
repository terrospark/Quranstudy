import { hijriMonthYear, monthYear } from "../../i18n/calendar";
import { intlHijri } from "../progress/hijri";

/** One month laid out for a Saturday-first calendar. */
export interface MonthGrid {
  title: string;
  /** False when the device could not give Hijri dates and this is the Gregorian month. */
  hijri: boolean;
  from: string;
  to: string;
  /** Blank cells before day 1, Saturday = 0. */
  leading: number;
  days: { date: string; label: number }[];
}

const DAY_MS = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const noon = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d, 12));
const leadingOf = (d: Date) => (d.getUTCDay() + 1) % 7;

function hijriGrid(today: Date): MonthGrid | null {
  let start = today;
  let h = intlHijri(start);
  for (let i = 0; h && h.day !== 1 && i < 31; i++) {
    start = new Date(start.getTime() - DAY_MS);
    h = intlHijri(start);
  }
  if (!h || h.day !== 1) return null;
  const first = h;
  const days: MonthGrid["days"] = [];
  for (let d = start; days.length < 31; d = new Date(d.getTime() + DAY_MS)) {
    const cur = intlHijri(d);
    if (!cur) return null;
    if (cur.month !== first.month) break;
    days.push({ date: iso(d), label: cur.day });
  }
  return {
    title: hijriMonthYear(first.month, first.year),
    hijri: true,
    from: days[0]!.date,
    to: days[days.length - 1]!.date,
    leading: leadingOf(start),
    days,
  };
}

function gregorianGrid(today: Date): MonthGrid {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const length = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const days = Array.from({ length }, (_, i) => ({
    date: iso(noon(y, m, i + 1)),
    label: i + 1,
  }));
  const title = monthYear(m + 1, y);
  return {
    title,
    hijri: false,
    from: days[0]!.date,
    to: days[length - 1]!.date,
    leading: leadingOf(noon(y, m, 1)),
    days,
  };
}

/** The Hijri month around today, or the Gregorian month when Hijri dates are unavailable. */
export function monthGrid(today: Date): MonthGrid {
  const local = noon(today.getFullYear(), today.getMonth(), today.getDate());
  return hijriGrid(local) ?? gregorianGrid(local);
}

/** "Rajab 1447" for a YYYY-MM-DD date, or null when the device cannot give Hijri dates. */
export function hijriMonthLabel(date: string): string | null {
  const h = intlHijri(new Date(`${date}T12:00:00Z`));
  return h ? hijriMonthYear(h.month, h.year) : null;
}
