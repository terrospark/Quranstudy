import { localDate } from '../../api/dates';
import type { DailyPortionDay } from '../../api/family';
import { weekdayLetter, weekdayName } from '../../i18n/calendar';

export type WeekDay = { date: string; status: 'done' | 'today' | 'rest' | 'missed'; letter: string; name: string };

const shift = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d! + n);
};

/** The last seven days ending today, oldest first, as the stats strip's week circles. */
export function weekDays(history: DailyPortionDay[] | undefined, today = localDate()): WeekDay[] {
  const byDate = new Map((history ?? []).map((d) => [d.date, d.status]));
  return Array.from({ length: 7 }, (_, i) => {
    const d = shift(today, i - 6);
    const date = localDate(d);
    const h = byDate.get(date);
    const status: WeekDay['status'] = h === 'done' ? 'done' : date === today ? 'today' : h === 'grace' ? 'rest' : 'missed';
    return {
      date,
      status,
      letter: weekdayLetter(d.getDay()),
      name: weekdayName(d.getDay()),
    };
  });
}
