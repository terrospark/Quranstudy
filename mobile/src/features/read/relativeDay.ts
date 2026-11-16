import { localDate } from '../../api/dates';
import { copy } from '../../copy';

/** "Today", "Yesterday", else "3 Nov". */
export function relativeDay(date: string, today = localDate()): string {
  if (date === today) return copy.readToday;
  const [y, m, d] = today.split('-').map(Number);
  if (date === localDate(new Date(y!, m! - 1, d! - 1))) return copy.readYesterday;
  const [dy, dm, dd] = date.split('-').map(Number);
  return new Date(dy!, dm! - 1, dd!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
