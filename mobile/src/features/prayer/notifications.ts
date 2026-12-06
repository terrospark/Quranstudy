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

type AlertContent = { title?: string | null; body?: string | null; data?: Record<string, unknown> | null };

/** Same text at the same moment: an alert already planned that need not be cancelled and planned again. */
function alertKey(content: AlertContent): string {
  return `${String(content.data?.fireAt ?? '')}|${content.data?.prayer ?? ''}|${content.title ?? ''}|${content.body ?? ''}`;
}

/**
 * Brings the planned prayer alerts in line with the settings. This runs on every return to the app,
 * so it changes only what differs: on most returns every alert is already right and nothing is
 * cancelled or planned (it used to cancel and re-plan all ~35 each time).
 */
async function applyPrayerNotificationSchedule(settings: PrayerSettings, currentLocation: PrayerLocation | null): Promise<void> {
  const scheduled = (await Notifications.getAllScheduledNotificationsAsync())
    .filter((notification) => notification.content.data?.prayerTimes === true);
  const cancelAll = () =>
    Promise.all(scheduled.map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));
  if (!settings.notificationsEnabled) {
    await cancelAll();
    return;
  }
  // Never prompts here: this runs on every foreground. Asking happens when the person turns the
  // switch on (setPrayerNotificationsEnabled); if permission has since been revoked, alerts go off quietly.
  const granted = await ensureNotificationPermission({ ask: false });
  if (!granted) {
    await cancelAll();
    settings.setNotificationsEnabled(false);
    return;
  }
  const wanted = buildPrayerSchedule(prayerScheduleSettings(settings, currentLocation)).map(({ prayer, fireAt }) => {
    const name = t(`prayer${prayer}`);
    const content = {
      title: t('prayerNotificationTitle', { prayer: name }),
      body: settings.advanceMinutes > 0
        ? t('prayerNotificationSoon', { prayer: name, minutes: settings.advanceMinutes })
        : t('prayerNotificationNow', { prayer: name }),
      sound: 'default' as const,
      data: { prayer, prayerTimes: true, fireAt: fireAt.getTime() },
    };
    return { key: alertKey(content), content, fireAt };
  });
  const wantedKeys = new Set(wanted.map((alert) => alert.key));
  const kept = new Set<string>();
  const stale = scheduled.filter((notification) => {
    const key = alertKey(notification.content as AlertContent);
    // A duplicate of one already kept is stale too.
    if (!wantedKeys.has(key) || kept.has(key)) return true;
    kept.add(key);
    return false;
  });
  await Promise.all(stale.map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));
  await Promise.all(wanted
    .filter((alert) => !kept.has(alert.key))
    .map(({ content, fireAt }) => Notifications.scheduleNotificationAsync({
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt },
    })));
}

/** The prayer alerts switch: turning it on asks for notification permission, and stays off if refused. */
export async function setPrayerNotificationsEnabled(settings: Pick<PrayerSettings, 'setNotificationsEnabled'>, on: boolean): Promise<void> {
  if (on && !(await ensureNotificationPermission({ ask: true }))) {
    settings.setNotificationsEnabled(false);
    return;
  }
  settings.setNotificationsEnabled(on);
}
