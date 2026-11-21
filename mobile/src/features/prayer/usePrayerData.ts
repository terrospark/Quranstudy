import { useEffect, useState } from 'react';
import { getZonedDateParts, calculatePrayerTimes, calculateSunnahTimes, METHOD_SPECS } from './times';
import { cityById } from './cities';
import { currentPrayerName, formatCountdown, nextPrayer } from './nextPrayer';
import { hijriDate } from './hijri';
import { usePrayerLocation } from './location';
import { usePrayerSettings } from './settings';

function localCalendarDate(year: number, month: number, day: number): Date {
  return new Date(year, month, day, 12);
}

export function usePrayerData() {
  const settings = usePrayerSettings();
  const { location } = usePrayerLocation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const dateParts = getZonedDateParts(now, location.timeZone);
  const calendarDate = localCalendarDate(dateParts.year, dateParts.month, dateParts.day);
  const tomorrowDate = localCalendarDate(dateParts.year, dateParts.month, dateParts.day + 1);
  const calcOpts = {
    highLatitudeRule: settings.highLatitudeRule ?? 'auto',
    hijriAdjustment: settings.hijriAdjustment,
    elevation: location.elevation,
    adjustments: settings.adjustments,
  } as const;
  const times = calculatePrayerTimes(location, calendarDate, settings.method, settings.asrSchool, calcOpts);
  const tomorrow = calculatePrayerTimes(location, tomorrowDate, settings.method, settings.asrSchool, calcOpts);
  const sunnah = calculateSunnahTimes(location, calendarDate, settings.method, settings.asrSchool, calcOpts);
  const next = nextPrayer(times, tomorrow, location, now);
  return {
    location,
    city: settings.useDeviceLocation
      ? location.name
      : cityById(settings.cityId).name,
    now,
    times,
    sunnah,
    methodSpec: METHOD_SPECS[settings.method] ?? METHOD_SPECS.mwl,
    currentPrayer: currentPrayerName(times, location, now),
    nextPrayer: next.name,
    nextPrayerTime: next.time,
    countdown: formatCountdown(next.remainingMs),
    hijri: hijriDate(new Date(Date.UTC(dateParts.year, dateParts.month, dateParts.day, 12)), settings.hijriAdjustment),
  };
}
