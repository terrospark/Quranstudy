import { copy } from '../../../copy';
import type { AyahOfDayOptions } from '../ayahOfDay';
import { dailyText } from '../dailyText';

/** The chosen weekdays in words. `days[0]` is Sunday. */
export function daysText(days: readonly boolean[]): string {
  const n = days.filter(Boolean).length;
  if (n === 7) return dailyText.everyDay;
  if (n === 0) return dailyText.noDays;
  if (n === 5 && !days[0] && !days[6]) return dailyText.weekdays;
  if (n === 1 && days[5]) return dailyText.fridays;
  return dailyText.daysAWeek(n);
}

/** When it arrives, in words: "15 min after Fajr" or "At a set time · 07:00". */
export function whenText(o: Pick<AyahOfDayOptions, 'when' | 'prayer' | 'after' | 'time'>): string {
  return o.when === 'time' ? `${copy.reminderAtTime} · ${o.time}` : copy.reminderAfterPrayer(o.after, copy[`prayer${o.prayer}` as const]);
}

/** The line under the screen's title: off, a missing day, or when and on which days. */
export function dailySummary(enabled: boolean, o: Pick<AyahOfDayOptions, 'when' | 'prayer' | 'after' | 'time' | 'days'>): string {
  if (!enabled) return dailyText.off;
  if (!o.days.some(Boolean)) return copy.ayahOfDayNoDays;
  return `${whenText(o)} · ${daysText(o.days)}`;
}
