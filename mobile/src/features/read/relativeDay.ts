import { localDate } from '../../api/dates';
import { copy } from '../../copy';
import { currentLanguage } from '../../i18n/store';

/** "Today", "Yesterday", else "3 Nov". */
export function relativeDay(date: string, today = localDate()): string {
  if (date === today) return copy.readToday;
  const [y, m, d] = today.split('-').map(Number);
  if (date === localDate(new Date(y!, m! - 1, d! - 1))) return copy.readYesterday;
  const [dy, dm, dd] = date.split('-').map(Number);
  const language = currentLanguage();
  // English keeps day-first order ("3 Nov"); digits stay Latin in every language.
  const locale = language === 'en' ? 'en-GB' : `${language}-u-nu-latn`;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(dy!, dm! - 1, dd!));
}
