import { DEFAULT_CITY_ID, cityById, type PrayerCity } from './cities';
import {
  calculatePrayerTimes,
  PRAYER_NAMES,
  type CalculationMethodId,
  type HighLatitudeRuleId,
  type PrayerName,
  type AsrSchool,
  wallTimeToInstant,
} from './times';

export type PrayerScheduleSettings = {
  method: CalculationMethodId;
  asrSchool: AsrSchool;
  highLatitudeRule?: HighLatitudeRuleId;
  hijriAdjustment?: -1 | 0 | 1;
  adjustments?: Partial<Record<PrayerName, number>>;
  cityId: string;
  city?: PrayerCity;
  advanceMinutes: 0 | 5 | 10 | 15 | 30;
  enabledPrayers: Record<PrayerName, boolean>;
};

export type PrayerNotification = {
  prayer: PrayerName;
  fireAt: Date;
  prayerAt: Date;
};

function dateForOffset(date: Date, timeZone: string, offset: number): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  const midnight = new Date(Date.UTC(year, month - 1, day + offset, 12));
  return new Date(midnight.getUTCFullYear(), midnight.getUTCMonth(), midnight.getUTCDate(), 12);
}

export function buildPrayerSchedule(
  settings: PrayerScheduleSettings,
  now = new Date(),
  days = 7,
): PrayerNotification[] {
  const city = settings.city ?? cityById(settings.cityId || DEFAULT_CITY_ID);
  const events: PrayerNotification[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = dateForOffset(now, city.timeZone, offset);
    const times = calculatePrayerTimes(city, date, settings.method, settings.asrSchool, {
      highLatitudeRule: settings.highLatitudeRule,
      hijriAdjustment: settings.hijriAdjustment,
      elevation: city.elevation,
      adjustments: settings.adjustments,
    });
    for (const prayer of PRAYER_NAMES) {
      if (!settings.enabledPrayers[prayer]) continue;
      const prayerAt = wallTimeToInstant(times[prayer], city.timeZone);
      const fireAt = new Date(prayerAt.getTime() - settings.advanceMinutes * 60_000);
      if (fireAt > now) events.push({ prayer, fireAt, prayerAt });
    }
  }
  return events.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
