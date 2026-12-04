import * as Notifications from 'expo-notifications';
import { ensureNotificationPermission } from '../../notifications/permission';
import { reminderContent } from './content';
import type { PlannedReminder } from './plan';

/** null = clear ours and schedule nothing. */
export type ReminderSchedule = { learnerId: string; plan: PlannedReminder[] } | null;

let notificationUpdateQueue = Promise.resolve();

export function rescheduleReminders(next: ReminderSchedule): Promise<void> {
  notificationUpdateQueue = notificationUpdateQueue
    .catch(() => undefined)
    .then(() => applyReminderSchedule(next));
  return notificationUpdateQueue;
}

async function applyReminderSchedule(next: ReminderSchedule): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((notification) => notification.content.data?.jariyaReminder === true)
    .map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));
  if (!next || next.plan.length === 0) return;
  // Background sync never prompts; only turning a reminder on asks.
  if (!(await ensureNotificationPermission({ ask: false }))) return;
  // iOS keeps at most 64 pending local notifications: reminders (<= 9) + prayer (<= 35) stay under it.
  await Promise.all(next.plan.map((reminder) => Notifications.scheduleNotificationAsync({
    content: reminderContent(reminder, next.learnerId),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.fireAt },
  })));
}
