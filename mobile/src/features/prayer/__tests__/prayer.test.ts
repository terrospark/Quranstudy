import { cityById, PRAYER_CITIES } from '../cities';
import { hijriDate } from '../hijri';
import { currentPrayerName, formatCountdown, nextPrayer } from '../nextPrayer';
import { qiblaBearing, normalizeHeading, signedTurn, distanceToKaabaKm } from '../qibla';
import { buildPrayerSchedule } from '../schedule';
import { mergePrayerSettings } from '../settings';
import {
  buildCalculationParameters,
  calculatePrayerTimes,
  calculateSunnahTimes,
  CALCULATION_METHOD_IDS,
  formatPrayerTime,
  METHOD_SPECS,
  sunsetDepressionAngle,
  wallTimeToInstant,
} from '../times';
import { Coordinates } from 'adhan';
import type { PrayerTimesByName } from '../times';
import type { PrayerSettings } from '../settings';
import * as Notifications from 'expo-notifications';
import { reschedulePrayerNotifications, setPrayerNotificationsEnabled } from '../notifications';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, canAskAgain: false }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, canAskAgain: false }),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock('expo-sensors', () => ({
  Magnetometer: {
    isAvailableAsync: jest.fn().mockResolvedValue(false),
    setUpdateInterval: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([
    { identifier: 'our-existing-reminder', content: { data: { prayerTimes: true } } },
    { identifier: 'another-feature', content: { data: { prayerTimes: false } } },
  ]),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled-id'),
}));

const wallTimes = (hours: number[]): PrayerTimesByName => ({
  Fajr: new Date(Date.UTC(2025, 0, 1, hours[0])),
  Dhuhr: new Date(Date.UTC(2025, 0, 1, hours[1])),
  Asr: new Date(Date.UTC(2025, 0, 1, hours[2])),
  Maghrib: new Date(Date.UTC(2025, 0, 1, hours[3])),
  Isha: new Date(Date.UTC(2025, 0, 1, hours[4])),
});

describe('prayer calculations', () => {
  it('ships a useful offline city list including Abuja and safe default', () => {
    expect(PRAYER_CITIES.length).toBeGreaterThanOrEqual(42);
    expect(cityById('missing-city').id).toBe('london');
    const abuja = cityById('abuja');
    expect(abuja).toMatchObject({
      id: 'abuja',
      name: 'Abuja',
      country: 'Nigeria',
      elevation: 480,
      timeZone: 'Africa/Lagos',
    });
  });

  it('applies horizon-dip elevation correction and precautionary offset to Maghrib', () => {
    const abuja = cityById('abuja');
    const date = new Date(2025, 10, 21, 12);
    expect(sunsetDepressionAngle(0)).toBeCloseTo(50 / 60, 4);
    expect(sunsetDepressionAngle(480)).toBeGreaterThan(sunsetDepressionAngle(0));

    const seaLevel = calculatePrayerTimes({ ...abuja, elevation: 0 }, date, 'mwl', 'standard', { elevation: 0 });
    const elevated = calculatePrayerTimes(abuja, date, 'mwl', 'standard');
    expect(elevated.Maghrib.getTime()).toBeGreaterThan(seaLevel.Maghrib.getTime());

    // Manual per-prayer adjustment shifts Maghrib and anchored Umm al-Qura Isha together.
    const baseUaq = calculatePrayerTimes(abuja, date, 'umm-al-qura', 'standard');
    const adjustedUaq = calculatePrayerTimes(abuja, date, 'umm-al-qura', 'standard', {
      adjustments: { Maghrib: 2 },
    });
    expect(adjustedUaq.Maghrib.getTime() - baseUaq.Maghrib.getTime()).toBe(120_000);
    expect(adjustedUaq.Isha.getTime() - adjustedUaq.Maghrib.getTime()).toBe(
      baseUaq.Isha.getTime() - baseUaq.Maghrib.getTime(),
    );
  });

  it('calculates five valid local-clock prayer times and formats them without the device timezone', () => {
    const london = cityById('london');
    const times = calculatePrayerTimes(london, new Date(2025, 4, 1, 12));
    expect(Object.keys(times)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(Object.values(times).every((time) => Number.isFinite(time.getTime()))).toBe(true);
    expect(times.Fajr.getTime()).toBeLessThan(times.Dhuhr.getTime());
    expect(times.Dhuhr.getTime()).toBeLessThan(times.Asr.getTime());
    expect(times.Asr.getTime()).toBeLessThan(times.Maghrib.getTime());
    expect(times.Maghrib.getTime()).toBeLessThan(times.Isha.getTime());
    expect(formatPrayerTime(new Date(Date.UTC(2025, 0, 1, 13, 5)), 'en-GB')).toBe('13:05');
  });

  it('uses the Hanafi Asr shadow rule to produce a later Asr time', () => {
    const london = cityById('london');
    const date = new Date(2025, 5, 1, 12);
    const standard = calculatePrayerTimes(london, date, 'mwl', 'standard');
    const hanafi = calculatePrayerTimes(london, date, 'mwl', 'hanafi');
    expect(hanafi.Asr.getTime()).toBeGreaterThan(standard.Asr.getTime());
  });

  it('validates all 12 official calculation methods, high-latitude safety in summer London, and 120-min Ramadan Isha for Umm al-Qura & Qatar', () => {
    const london = cityById('london');
    const summerSolstice = new Date(2025, 5, 21, 12);

    expect(CALCULATION_METHOD_IDS).toHaveLength(12);
    for (const methodId of CALCULATION_METHOD_IDS) {
      expect(METHOD_SPECS[methodId]).toBeDefined();
      const times = calculatePrayerTimes(london, summerSolstice, methodId, 'standard');
      // With SeventhOfTheNight recommended for London (lat 51.5N > 48N), Fajr is around 01:40..02:45, never collapsing to 00:02 solar midnight!
      expect(times.Fajr.getUTCHours()).toBeGreaterThanOrEqual(1);
      expect(times.Fajr.getTime()).toBeLessThan(times.Dhuhr.getTime());
      expect(times.Dhuhr.getTime()).toBeLessThan(times.Asr.getTime());
      expect(times.Asr.getTime()).toBeLessThan(times.Maghrib.getTime());
      expect(times.Maghrib.getTime()).toBeLessThan(times.Isha.getTime());
    }

    // Verify Sunrise, Islamic Midnight, and Last Third of the Night (Tahajjud)
    const sunnah = calculateSunnahTimes(london, summerSolstice, 'mwl', 'standard');
    expect(sunnah.sunrise.getTime()).toBeGreaterThan(calculatePrayerTimes(london, summerSolstice, 'mwl', 'standard').Fajr.getTime());
    expect(sunnah.lastThirdOfTheNight.getTime()).toBeGreaterThan(sunnah.middleOfTheNight.getTime());

    // 2025-03-05 is in Ramadan 1446 AH -> Umm al-Qura and Qatar must use 120-min Isha interval
    const meccaCoords = new Coordinates(21.3891, 39.8579);
    const ramadanUtc = new Date(Date.UTC(2025, 2, 5, 12));
    const nonRamadanUtc = new Date(Date.UTC(2025, 4, 15, 12));
    expect(buildCalculationParameters('umm-al-qura', 'standard', meccaCoords, ramadanUtc).ishaInterval).toBe(120);
    expect(buildCalculationParameters('qatar', 'standard', meccaCoords, ramadanUtc).ishaInterval).toBe(120);
    expect(buildCalculationParameters('umm-al-qura', 'standard', meccaCoords, nonRamadanUtc).ishaInterval).toBe(90);
  });

  it('converts city wall time correctly across standard and daylight time', () => {
    const noon = new Date(Date.UTC(2025, 0, 15, 12));
    expect(wallTimeToInstant(noon, 'Europe/Paris').toISOString()).toBe('2025-01-15T11:00:00.000Z');
    expect(wallTimeToInstant(noon, 'Europe/London').toISOString()).toBe('2025-01-15T12:00:00.000Z');
    expect(wallTimeToInstant(new Date(Date.UTC(2025, 6, 15, 12)), 'Europe/London').toISOString()).toBe('2025-07-15T11:00:00.000Z');
    expect(wallTimeToInstant(noon, 'America/New_York').toISOString()).toBe('2025-01-15T17:00:00.000Z');
  });

  it('selects today and next-day prayers using the selected timezone', () => {
    const today = wallTimes([5, 12, 15, 18, 20]);
    const tomorrow = wallTimes([5, 12, 15, 18, 20]);
    const beforeDhuhr = new Date('2025-01-01T16:59:00.000Z'); // 11:59 in New York
    const next = nextPrayer(today, tomorrow, { timeZone: 'America/New_York' }, beforeDhuhr);
    expect(next.name).toBe('Dhuhr');
    expect(next.timestamp.toISOString()).toBe('2025-01-01T17:00:00.000Z');
    expect(currentPrayerName(today, { timeZone: 'America/New_York' }, new Date('2025-01-01T17:01:00.000Z'))).toBe('Dhuhr');
    expect(nextPrayer(today, tomorrow, { timeZone: 'America/New_York' }, new Date('2025-01-02T02:00:00.000Z')).name).toBe('Fajr');
    expect(formatCountdown(3_661_000)).toBe('1h 1m');
    expect(formatCountdown(59_999)).toBe('0m');
  });

  it('computes Hijri date offline and limits adjustment to one day', () => {
    const date = new Date(Date.UTC(2025, 2, 1, 12));
    const base = hijriDate(date);
    expect(base.day).toBeGreaterThan(0);
    expect(base.year).toBeGreaterThan(1400);
    expect(base.formatted).toContain(base.month);
    expect(hijriDate(date, 1).day).toBe(hijriDate(date, 3).day);
  });

  it('computes a normalized Qibla bearing and heading', () => {
    expect(qiblaBearing(21.4225, 39.8262)).toBeGreaterThanOrEqual(0);
    expect(qiblaBearing(21.4225, 39.8262)).toBeLessThan(360);
    expect(qiblaBearing(51.5072, -0.1276)).toBeGreaterThan(100);
    expect(qiblaBearing(51.5072, -0.1276)).toBeLessThan(130);
    expect(normalizeHeading(-10)).toBe(350);
    expect(normalizeHeading(370)).toBe(10);
  });
});

describe('prayer schedule and preferences', () => {
  const enabledPrayers = { Fajr: true, Dhuhr: false, Asr: false, Maghrib: false, Isha: false };

  it('builds seven days of local notifications and applies lead time', () => {
    const settings = {
      method: 'mwl' as const,
      asrSchool: 'standard' as const,
      cityId: 'london',
      advanceMinutes: 10 as const,
      enabledPrayers,
    };
    const now = new Date('2025-05-01T00:00:00.000Z');
    const events = buildPrayerSchedule(settings, now);
    expect(events).toHaveLength(7);
    expect(events.every((event) => event.prayer === 'Fajr')).toBe(true);
    expect(events.every((event) => event.prayerAt.getTime() - event.fireAt.getTime() === 600_000)).toBe(true);
    expect(events[0].fireAt.getTime()).toBeGreaterThan(now.getTime());
    expect(buildPrayerSchedule({ ...settings, advanceMinutes: 0 }, now)[0].fireAt.getTime()).toBeGreaterThan(events[0].fireAt.getTime());
  });

  it('defaults safely and merges stored prayer preferences', () => {
    const current = {
      method: 'mwl',
      asrSchool: 'standard',
      cityId: 'london',
      useDeviceLocation: true,
      hijriAdjustment: 0,
      notificationsEnabled: false,
      enabledPrayers: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
      advanceMinutes: 0,
    } as PrayerSettings;
    const merged = mergePrayerSettings({
      method: 'invalid',
      cityId: 'paris',
      hijriAdjustment: 9,
      advanceMinutes: 7,
      adjustments: { Maghrib: 42, Fajr: -3 },
    }, current);
    expect(merged.method).toBe('mwl');
    expect(merged.cityId).toBe('paris');
    expect(merged.hijriAdjustment).toBe(0);
    expect(merged.advanceMinutes).toBe(0);
    expect(merged.notificationsEnabled).toBe(false);
    expect(merged.adjustments).toEqual({ Fajr: -3, Dhuhr: 0, Asr: 0, Maghrib: 15, Isha: 0 });
  });

  it('replaces only its own local notifications and schedules enabled prayers', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2025-05-01T00:00:00.000Z'));
    const settings = {
      method: 'mwl',
      asrSchool: 'standard',
      cityId: 'london',
      useDeviceLocation: false,
      notificationsEnabled: true,
      enabledPrayers: { Fajr: true, Dhuhr: false, Asr: false, Maghrib: false, Isha: false },
      advanceMinutes: 5,
      setNotificationsEnabled: jest.fn(),
    } as unknown as PrayerSettings;
    await reschedulePrayerNotifications(settings, null);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('our-existing-reminder');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('another-feature');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(7);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({
        title: 'Fajr prayer',
        body: 'Fajr begins in 5 minutes.',
        sound: 'default',
        data: { prayer: 'Fajr', prayerTimes: true, fireAt: expect.any(Number) },
      }),
      trigger: expect.objectContaining({ type: 'date', date: expect.any(Date) }),
    }));
    jest.useRealTimers();
  });

  it('leaves an up-to-date schedule alone on a return to the app, and fills only what is missing', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2025-05-01T00:00:00.000Z'));
    const settings = {
      method: 'mwl',
      asrSchool: 'standard',
      cityId: 'london',
      useDeviceLocation: false,
      notificationsEnabled: true,
      enabledPrayers: { Fajr: true, Dhuhr: false, Asr: false, Maghrib: false, Isha: false },
      advanceMinutes: 5,
      setNotificationsEnabled: jest.fn(),
    } as unknown as PrayerSettings;
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
    const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
    schedule.mockClear();
    await reschedulePrayerNotifications(settings, null);
    const planned = schedule.mock.calls.map(([request], i) => ({ identifier: `fajr-${i}`, content: request.content }));
    expect(planned).toHaveLength(7);

    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce(planned);
    schedule.mockClear();
    cancel.mockClear();
    await reschedulePrayerNotifications(settings, null);
    expect(cancel).not.toHaveBeenCalled();
    expect(schedule).not.toHaveBeenCalled();

    // One alert has gone missing: only it is planned again.
    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce(planned.slice(1));
    await reschedulePrayerNotifications(settings, null);
    expect(cancel).not.toHaveBeenCalled();
    expect(schedule).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('never prompts from a foreground re-sync, and switches alerts off quietly when permission is gone', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    (Notifications.requestPermissionsAsync as jest.Mock).mockClear();
    const settings = { notificationsEnabled: true, setNotificationsEnabled: jest.fn() } as unknown as PrayerSettings;
    await reschedulePrayerNotifications(settings, null);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(settings.setNotificationsEnabled).toHaveBeenCalledWith(false);
  });

  it('asks for permission when the switch is turned on, and stays off if it is refused', async () => {
    const settings = { setNotificationsEnabled: jest.fn() };
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    await setPrayerNotificationsEnabled(settings, true);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
    expect(settings.setNotificationsEnabled).toHaveBeenLastCalledWith(false);
    await setPrayerNotificationsEnabled(settings, true);
    expect(settings.setNotificationsEnabled).toHaveBeenLastCalledWith(true);
  });

  it('schedules alerts with the same minute adjustments the prayer card shows', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2025-05-01T00:00:00.000Z'));
    const base = {
      method: 'mwl',
      asrSchool: 'standard',
      cityId: 'london',
      useDeviceLocation: false,
      notificationsEnabled: true,
      enabledPrayers: { Fajr: true, Dhuhr: false, Asr: false, Maghrib: false, Isha: false },
      advanceMinutes: 0,
      setNotificationsEnabled: jest.fn(),
    } as unknown as PrayerSettings;
    const firstAlert = async (settings: PrayerSettings) => {
      (Notifications.scheduleNotificationAsync as jest.Mock).mockClear();
      await reschedulePrayerNotifications(settings, null);
      const dates = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls
        .map(([request]) => (request.trigger.date as Date).getTime());
      return Math.min(...dates);
    };
    const plain = await firstAlert(base);
    const adjusted = await firstAlert({
      ...base,
      adjustments: { Fajr: 7, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 },
    } as PrayerSettings);
    expect(adjusted - plain).toBe(7 * 60_000);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.objectContaining({ title: 'Fajr prayer', body: 'It is time for Fajr.' }),
    }));
    jest.useRealTimers();
  });

  it('turns the short way round and measures the distance to the Kaaba', () => {
    expect(signedTurn(350, 10)).toBe(20);
    expect(signedTurn(10, 350)).toBe(-20);
    expect(signedTurn(0, 180)).toBe(180);
    expect(distanceToKaabaKm(21.4225, 39.8262)).toBeLessThan(1);
    expect(Math.round(distanceToKaabaKm(51.5072, -0.1276) / 100)).toBe(48);
  });
});
