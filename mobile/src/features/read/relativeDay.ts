import { localDate } from '../../api/dates';
import { copy } from '../../copy';
import { dayMonth } from '../../i18n/calendar';

/** "Today", "Yesterday", else "3 Nov". */
export function relativeDay(date: string, today = localDate()): string {
  if (date === today) return copy.readToday;
  const [y, m, d] = today.split('-').map(Number);
  if (date === localDate(new Date(y!, m! - 1, d! - 1))) return copy.readYesterday;
  const [, month, day] = date.split('-').map(Number);
  return dayMonth(month!, day!);
}
