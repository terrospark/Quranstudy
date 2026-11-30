import * as Notifications from 'expo-notifications';
import { t } from '../../i18n/store';
import { cityById } from './cities';
import { buildPrayerSchedule } from './schedule';
import type { PrayerSettings } from './settings';
import type { PrayerLocation } from './location';

let notificationUpdateQueue = Promise.resolve();

export function reschedulePrayerNotifications(settings: PrayerSettings, currentLocation: PrayerLocation | null): Promise<void> {
  notificationUpdateQueue = notificationUpdateQueue
    .catch(() => undefined)
    .then(() => applyPrayerNotificationSchedule(settings, currentLocation));
  return notificationUpdateQueue;
}

async function applyPrayerNotificationSchedule(settings: PrayerSettings, currentLocation: PrayerLocation | null): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((notification) => notification.content.data?.prayerTimes === true)
    .map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));
  if (!settings.notificationsEnabled) {
    return;
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    settings.setNotificationsEnabled(false);
    return;
  }
  const city = settings.useDeviceLocation && currentLocation
    ? { ...currentLocation, id: 'current-location', country: '' }
    : cityById(settings.cityId);
  const schedule = buildPrayerSchedule({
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
  });
  await Promise.all(schedule.map(({ prayer, fireAt }) => {
    const name = t(`prayer${prayer}`);
    return Notifications.scheduleNotificationAsync({
      content: {
        title: t('prayerNotificationTitle', { prayer: name }),
        body: settings.advanceMinutes > 0
          ? t('prayerNotificationSoon', { prayer: name, minutes: settings.advanceMinutes })
          : t('prayerNotificationNow', { prayer: name }),
        sound: 'default',
        data: { prayer, prayerTimes: true },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt },
    });
  }));
}
