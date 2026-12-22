import { useMemo } from 'react';
import { useLanguageCode } from '../../i18n/store';
import { calculatePrayerTimes, calculateSunnahTimes, METHOD_SPECS } from './times';
import { cityById } from './cities';
import { currentPrayerName, formatCountdown, nextPrayer } from './nextPrayer';
import { hijriDate } from './hijri';
import { usePrayerLocation } from './location';
import { usePrayerSettings } from './settings';
import { usePrayerDay, usePrayerNow } from './prayerClock';

function localCalendarDate(year: number, month: number, day: number): Date {
  return new Date(year, month, day, 12);
}

function dayParts(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
}

/** Today's and tomorrow's times for a place: worked out once a day, not on every clock tick. */
function useDayTimes() {
  const settings = usePrayerSettings();
  const language = useLanguageCode();
  const { location } = usePrayerLocation();
  const today = usePrayerDay(location.timeZone);
  // The location comes back as a new object on each render, so key the work on its fields.
  const { latitude, longitude, elevation, timeZone, name } = location;
  const day = useMemo(() => {
    const place = { latitude, longitude, elevation, timeZone, name };
    const { year, month, day: date } = dayParts(today);
    const calendarDate = localCalendarDate(year, month, date);
    const tomorrowDate = localCalendarDate(year, month, date + 1);
    const calcOpts = {
      highLatitudeRule: settings.highLatitudeRule ?? 'auto',
      hijriAdjustment: settings.hijriAdjustment,
      elevation,
      adjustments: settings.adjustments,
    } as const;
    return {
      times: calculatePrayerTimes(place, calendarDate, settings.method, settings.asrSchool, calcOpts),
      tomorrow: calculatePrayerTimes(place, tomorrowDate, settings.method, settings.asrSchool, calcOpts),
      sunnah: calculateSunnahTimes(place, calendarDate, settings.method, settings.asrSchool, calcOpts),
      hijri: hijriDate(new Date(Date.UTC(year, month, date, 12)), settings.hijriAdjustment, language),
    };
  }, [
    today,
    language,
    latitude,
    longitude,
    elevation,
    timeZone,
    name,
    settings.method,
    settings.asrSchool,
    settings.highLatitudeRule,
    settings.hijriAdjustment,
    settings.adjustments,
  ]);
  return { settings, location, day };
}

export function usePrayerData() {
  const { settings, location, day } = useDayTimes();
  const now = usePrayerNow();
  const next = nextPrayer(day.times, day.tomorrow, location, now);
  return {
    location,
    city: settings.useDeviceLocation
      ? location.name
      : cityById(settings.cityId).name,
    now,
    times: day.times,
    sunnah: day.sunnah,
    methodSpec: METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl,
    currentPrayer: currentPrayerName(day.times, location, now),
    nextPrayer: next.name,
    nextPrayerTime: next.time,
    countdown: formatCountdown(next.remainingMs),
    hijri: day.hijri,
  };
}

/** Today's Hijri date. Re-renders when the day changes, not on every clock tick. */
export function useHijri() {
  return useDayTimes().day.hijri;
}
