import { cityById, DEFAULT_CITY_ID } from '../cities';
import { buildPrayerSchedule, prayerDays, prayerScheduleSettings } from '../schedule';
import type { PrayerSettings } from '../settings';
import type { PrayerLocation } from '../location';
import { PRAYER_NAMES } from '../times';

const base = { method: 'mwl' as const, asrSchool: 'standard' as const, cityId: DEFAULT_CITY_ID };
const now = new Date('2026-12-04T03:00:00Z');

describe('prayerDays', () => {
  it('returns each day with five ordered prayer instants', () => {
    const days = prayerDays(base, now, 2);
    expect(days).toHaveLength(2);
    expect(days.map((day) => day.date)).toEqual(['2026-12-04', '2026-12-05']);
    for (const day of days) {
      for (const name of PRAYER_NAMES) expect(day.times[name]).toBeInstanceOf(Date);
      const { Fajr, Dhuhr, Asr, Maghrib, Isha } = day.times;
      expect(Fajr.getTime()).toBeLessThan(Dhuhr.getTime());
      expect(Dhuhr.getTime()).toBeLessThan(Asr.getTime());
      expect(Asr.getTime()).toBeLessThan(Maghrib.getTime());
      expect(Maghrib.getTime()).toBeLessThan(Isha.getTime());
    }
  });

  it('matches buildPrayerSchedule for the prayers still ahead', () => {
    const enabledPrayers = { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true };
    const scheduled = buildPrayerSchedule({ ...base, advanceMinutes: 0, enabledPrayers }, now, 2);
    const expected = prayerDays(base, now, 2)
      .flatMap((day) => PRAYER_NAMES.map((name) => day.times[name]))
      .filter((at) => at > now)
      .map((at) => at.getTime())
      .sort((a, b) => a - b);
    expect(scheduled.map((event) => event.prayerAt.getTime())).toEqual(expected);
  });
});

describe('prayerScheduleSettings', () => {
  const stored = {
    ...base,
    useDeviceLocation: true,
    advanceMinutes: 5,
    enabledPrayers: { Fajr: true, Dhuhr: false, Asr: true, Maghrib: true, Isha: true },
  } as unknown as PrayerSettings;
  const location: PrayerLocation = { name: 'Here', latitude: 9, longitude: 7, elevation: 400, timeZone: 'Africa/Lagos' };

  it('uses the device location when allowed and available', () => {
    const result = prayerScheduleSettings(stored, location);
    expect(result.city?.id).toBe('current-location');
    expect(result.highLatitudeRule).toBe('auto');
    expect(result.advanceMinutes).toBe(5);
  });

  it('uses the chosen city when device location is off', () => {
    const result = prayerScheduleSettings({ ...stored, useDeviceLocation: false }, location);
    expect(result.city).toEqual(cityById(DEFAULT_CITY_ID));
  });

  it('follows the time-zone city the prayer card uses when there is no device fix', () => {
    const zone = jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(() => ({ resolvedOptions: () => ({ timeZone: 'Africa/Lagos' }) }) as Intl.DateTimeFormat);
    try {
      const result = prayerScheduleSettings(stored, null);
      expect(result.city?.timeZone).toBe('Africa/Lagos');
      expect(result.city?.id).not.toBe(DEFAULT_CITY_ID);
    } finally {
      zone.mockRestore();
    }
  });
});
