import * as Notifications from 'expo-notifications';
import { t } from '../../i18n/store';
import { ensureNotificationPermission } from '../../notifications/permission';
import { buildPrayerSchedule, prayerScheduleSettings } from './schedule';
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
  // Never prompts here: this runs on every foreground. Asking happens when the person turns the
  // switch on (setPrayerNotificationsEnabled); if permission has since been revoked, alerts go off quietly.
  const granted = await ensureNotificationPermission({ ask: false });
  if (!granted) {
    settings.setNotificationsEnabled(false);
    return;
  }
  const schedule = buildPrayerSchedule(prayerScheduleSettings(settings, currentLocation));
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

/** The prayer alerts switch: turning it on asks for notification permission, and stays off if refused. */
export async function setPrayerNotificationsEnabled(settings: Pick<PrayerSettings, 'setNotificationsEnabled'>, on: boolean): Promise<void> {
  if (on && !(await ensureNotificationPermission({ ask: true }))) {
    settings.setNotificationsEnabled(false);
    return;
  }
  settings.setNotificationsEnabled(on);
}
