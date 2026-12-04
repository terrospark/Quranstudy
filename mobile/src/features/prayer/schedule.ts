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
import type { PrayerSettings } from './settings';
import type { PrayerLocation } from './location';
import { resolvePrayerLocation } from './resolveLocation';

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

export type PrayerDay = {
  /** YYYY-MM-DD in the city's zone. */
  date: string;
  /** The day's five prayer instants. */
  times: Record<PrayerName, Date>;
};

const pad = (value: number) => String(value).padStart(2, '0');

/** Each day's five prayer instants from `now`'s day, unfiltered (past prayers included). */
export function prayerDays(
  settings: Omit<PrayerScheduleSettings, 'advanceMinutes' | 'enabledPrayers'>,
  now = new Date(),
  days = 7,
): PrayerDay[] {
  const city = settings.city ?? cityById(settings.cityId || DEFAULT_CITY_ID);
  const result: PrayerDay[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = dateForOffset(now, city.timeZone, offset);
    const wallTimes = calculatePrayerTimes(city, date, settings.method, settings.asrSchool, {
      highLatitudeRule: settings.highLatitudeRule,
      hijriAdjustment: settings.hijriAdjustment,
      elevation: city.elevation,
      adjustments: settings.adjustments,
    });
    const times = {} as Record<PrayerName, Date>;
    for (const prayer of PRAYER_NAMES) times[prayer] = wallTimeToInstant(wallTimes[prayer], city.timeZone);
    result.push({ date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, times });
  }
  return result;
}

/** The schedule inputs the prayer card uses, from stored settings and the device location. */
export function prayerScheduleSettings(
  settings: PrayerSettings,
  currentLocation: PrayerLocation | null,
): PrayerScheduleSettings {
  // The same place the prayer card shows, so alerts and reminders agree with it (a city in the
  // device's time zone when there is no location fix, not the London default).
  const city = { id: 'current-location', country: '', ...resolvePrayerLocation(settings, currentLocation) };
  return {
    method: settings.method,
    asrSchool: settings.asrSchool,
    cityId: settings.cityId,
    city,
    advanceMinutes: settings.advanceMinutes,
    enabledPrayers: settings.enabledPrayers,
    // The same options the prayer card uses, so an alert fires at the time the app shows.
    highLatitudeRule: settings.highLatitudeRule ?? 'auto',
    hijriAdjustment: settings.hijriAdjustment,
    adjustments: settings.adjustments,
  };
}

export function buildPrayerSchedule(
  settings: PrayerScheduleSettings,
  now = new Date(),
  days = 7,
): PrayerNotification[] {
  const events: PrayerNotification[] = [];
  for (const day of prayerDays(settings, now, days)) {
    for (const prayer of PRAYER_NAMES) {
      if (!settings.enabledPrayers[prayer]) continue;
      const prayerAt = day.times[prayer];
      const fireAt = new Date(prayerAt.getTime() - settings.advanceMinutes * 60_000);
      if (fireAt > now) events.push({ prayer, fireAt, prayerAt });
    }
  }
  return events.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}
