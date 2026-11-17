import * as Notifications from 'expo-notifications';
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
  });
  await Promise.all(schedule.map(({ prayer, fireAt }) =>
    Notifications.scheduleNotificationAsync({
      content: {
        title: `${prayer} prayer`,
        body: settings.advanceMinutes > 0 ? `${prayer} begins in ${settings.advanceMinutes} minutes.` : `It is time for ${prayer}.`,
        sound: 'default',
        data: { prayer, prayerTimes: true },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt },
    }),
  ));
}
