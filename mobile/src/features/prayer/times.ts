import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import type { PrayerCity } from './cities';

export type CalculationMethodId = 'mwl' | 'isna' | 'umm-al-qura' | 'egyptian' | 'karachi';
export type AsrSchool = 'standard' | 'hanafi';
export type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type PrayerTimesByName = Record<PrayerName, Date>;

export const CALCULATION_METHODS: readonly { value: CalculationMethodId; label: string }[] = [
  { value: 'mwl', label: 'Muslim World League' },
  { value: 'isna', label: 'ISNA' },
  { value: 'umm-al-qura', label: 'Umm al-Qura' },
  { value: 'egyptian', label: 'Egyptian' },
  { value: 'karachi', label: 'Karachi' },
];

export const PRAYER_NAMES: readonly PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

function parameters(method: CalculationMethodId, asrSchool: AsrSchool) {
  const result = {
    mwl: CalculationMethod.MuslimWorldLeague,
    isna: CalculationMethod.NorthAmerica,
    'umm-al-qura': CalculationMethod.UmmAlQura,
    egyptian: CalculationMethod.Egyptian,
    karachi: CalculationMethod.Karachi,
  }[method]();
  result.madhab = asrSchool === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return result;
}

/** Input date is interpreted as a calendar date in the selected location's timezone. */
export function calculatePrayerTimes(
  location: Pick<PrayerCity, 'latitude' | 'longitude'> & { timeZone?: string },
  date: Date,
  method: CalculationMethodId = 'mwl',
  asrSchool: AsrSchool = 'standard',
): PrayerTimesByName {
  // adhan uses the input's local calendar fields and emits Dates whose UTC clock
  // fields represent local wall time. Noon avoids crossing calendar boundaries.
  const localDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const times = new PrayerTimes(new Coordinates(location.latitude, location.longitude), localDate, parameters(method, asrSchool));
  // adhan returns true instants; the rest of the feature works in the city's wall clock (UTC fields).
  const wall = (instant: Date) => (location.timeZone ? instantToWallTime(instant, location.timeZone) : instant);
  return {
    Fajr: wall(times.fajr),
    Dhuhr: wall(times.dhuhr),
    Asr: wall(times.asr),
    Maghrib: wall(times.maghrib),
    Isha: wall(times.isha),
  };
}

/** The clock reading in `timeZone` at `instant`, stored in a Date's UTC fields. */
export function instantToWallTime(instant: Date, timeZone: string): Date {
  const zoned = getZonedDateParts(instant, timeZone);
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: string) => Number(clock.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(zoned.year, zoned.month, zoned.day, part('hour'), part('minute'), part('second')));
}

/** Format the civil clock returned by adhan without applying the device timezone. */
export function formatPrayerTime(time: Date, locale = 'en'): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(time);
}

export function getZonedDateParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === 'year')?.value),
    month: Number(parts.find((part) => part.type === 'month')?.value) - 1,
    day: Number(parts.find((part) => part.type === 'day')?.value),
  };
}

/** Convert adhan's civil-time Date into an actual instant in the city's timezone. */
export function wallTimeToInstant(wallTime: Date, timeZone: string): Date {
  const target = Date.UTC(
    wallTime.getUTCFullYear(),
    wallTime.getUTCMonth(),
    wallTime.getUTCDate(),
    wallTime.getUTCHours(),
    wallTime.getUTCMinutes(),
    wallTime.getUTCSeconds(),
  );
  let instant = target;
  for (let i = 0; i < 2; i += 1) {
    const zoned = getZonedDateParts(new Date(instant), timeZone);
    const zonedClock = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(instant));
    const hour = Number(zonedClock.find((part) => part.type === 'hour')?.value);
    const minute = Number(zonedClock.find((part) => part.type === 'minute')?.value);
    const second = Number(zonedClock.find((part) => part.type === 'second')?.value);
    const represented = Date.UTC(zoned.year, zoned.month, zoned.day, hour, minute, second);
    instant += target - represented;
  }
  return new Date(instant);
}
