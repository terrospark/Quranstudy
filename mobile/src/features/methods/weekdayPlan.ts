import { MAX_PASSAGE_AYAT } from '../recite/recitePassage';
import { METHOD_SIZE, type MethodId } from './methods';

/** 0 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** New ayat of one surah, split over the chosen weekdays. Dates are local YYYY-MM-DD. */
export interface WeekdayPlan {
  chapter: number;
  from: number;
  to: number;
  weekdays: Weekday[];
  perDay: number;
  startOn: string;
  method: MethodId;
}

export interface PlanPortion {
  index: number;
  verseKeys: string[];
}

const DAY_MS = 86_400_000;

function parse(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function format(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/** Calendar arithmetic on YYYY-MM-DD; UTC so the device time zone and DST cannot shift it. */
export function addDays(date: string, n: number): string {
  return format(parse(date) + n * DAY_MS);
}

export function weekdayOf(date: string): Weekday {
  return new Date(parse(date)).getUTCDay() as Weekday;
}

/** A portion never holds more ayat than the method walks in one run (3x3: 3, Kuttab: 5, counter: 1). */
export function splitIntoPortions(
  plan: Pick<WeekdayPlan, 'chapter' | 'from' | 'to' | 'perDay' | 'method'>,
): PlanPortion[] {
  const size = Math.min(MAX_PASSAGE_AYAT, METHOD_SIZE[plan.method], Math.max(1, Math.floor(plan.perDay) || 1));
  const portions: PlanPortion[] = [];
  for (let start = plan.from; start <= plan.to; start += size) {
    const end = Math.min(start + size - 1, plan.to);
    const verseKeys: string[] = [];
    for (let v = start; v <= end; v += 1) verseKeys.push(`${plan.chapter}:${v}`);
    portions.push({ index: portions.length, verseKeys });
  }
  return portions;
}

/** Next `count` plan dates from `fromDate` (inclusive) that fall on the chosen weekdays. [] when weekdays is empty. */
export function planDates(weekdays: readonly Weekday[], fromDate: string, count: number): string[] {
  if (weekdays.length === 0 || count <= 0) return [];
  const chosen = new Set<number>(weekdays);
  const dates: string[] = [];
  // A valid weekday recurs within 7 days; the bound also stops bad saved data (weekday 7, a malformed date).
  for (let i = 0; i < count * 7 + 7 && dates.length < count; i += 1) {
    const date = addDays(fromDate, i);
    if (chosen.has(weekdayOf(date))) dates.push(date);
  }
  return dates;
}

/** First unfinished portion, if today is a plan day; otherwise null with the next plan date. Missed days roll forward. */
export function todaysPortion(
  plan: WeekdayPlan,
  finished: ReadonlySet<number>,
  today: string,
): { portion: PlanPortion | null; nextOn: string | null; left: number } {
  const unfinished = splitIntoPortions(plan).filter((p) => !finished.has(p.index));
  const left = unfinished.length;
  if (left === 0) return { portion: null, nextOn: null, left };

  const from = today < plan.startOn ? plan.startOn : today;
  const [next] = planDates(plan.weekdays, from, 1);
  if (!next) return { portion: null, nextOn: null, left };
  if (next === today) return { portion: unfinished[0], nextOn: null, left };
  return { portion: null, nextOn: next, left };
}
