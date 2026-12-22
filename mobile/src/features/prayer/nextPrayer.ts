import { hoursAndMinutes } from '../../i18n/calendar';
import type { PrayerCity } from './cities';
import { getZonedDateParts, wallTimeToInstant } from './times';
import type { PrayerName, PrayerTimesByName } from './times';

export type NextPrayer = { name: PrayerName; time: Date; timestamp: Date; remainingMs: number };

export function nextPrayer(
  today: PrayerTimesByName,
  tomorrow: PrayerTimesByName,
  city: Pick<PrayerCity, 'timeZone'>,
  now = new Date(),
): NextPrayer {
  const local = getZonedDateParts(now, city.timeZone);
  for (const name of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) {
    const time = today[name];
    const timestamp = wallTimeToInstant(time, city.timeZone);
    if (timestamp.getTime() > now.getTime()) {
      return { name, time, timestamp, remainingMs: timestamp.getTime() - now.getTime() };
    }
  }
  const time = tomorrow.Fajr;
  const tomorrowWallTime = new Date(Date.UTC(local.year, local.month, local.day + 1, time.getUTCHours(), time.getUTCMinutes()));
  const timestamp = wallTimeToInstant(tomorrowWallTime, city.timeZone);
  return { name: 'Fajr', time: tomorrowWallTime, timestamp, remainingMs: Math.max(0, timestamp.getTime() - now.getTime()) };
}

export function currentPrayerName(
  today: PrayerTimesByName,
  city: Pick<PrayerCity, 'timeZone'>,
  now = new Date(),
): PrayerName {
  let current: PrayerName = 'Isha';
  for (const name of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) {
    if (wallTimeToInstant(today[name], city.timeZone).getTime() <= now.getTime()) current = name;
  }
  return current;
}

export function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return hoursAndMinutes(hours, minutes);
}
