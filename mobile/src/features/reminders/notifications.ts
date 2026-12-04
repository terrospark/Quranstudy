import * as Notifications from 'expo-notifications';
import { ensureNotificationPermission } from '../../notifications/permission';
import { reminderContent } from './content';
import type { PlannedReminder } from './plan';
import type { ReminderKind } from './prefs';

/**
 * null = clear ours and schedule nothing. `keep` names kinds that could not be planned this run
 * (their inputs are unknown, not off): that Learner's pending reminders of those kinds stay as they are.
 */
export type ReminderSchedule = { learnerId: string; plan: PlannedReminder[]; keep?: ReminderKind[] } | null;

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
    .filter((notification) => {
      const data = notification.content.data;
      if (data?.jariyaReminder !== true) return false;
      const kept = !!next?.keep?.includes(data.kind as ReminderKind) && data.learnerId === next.learnerId;
      return !kept;
    })
    .map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));
  if (!next || next.plan.length === 0) return;
  // Background sync never prompts; only turning a reminder on asks.
  if (!(await ensureNotificationPermission({ ask: false }))) return;
  // iOS keeps at most 64 pending local notifications: reminders (<= 9) + prayer (<= 35) stay under it.
  const results = await Promise.allSettled(next.plan.map((reminder) => Notifications.scheduleNotificationAsync({
    content: reminderContent(reminder, next.learnerId),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.fireAt },
  })));
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (!failed) return;
  // Settle only when nothing is in flight, and undo what did register so the next run can't leave duplicates.
  await Promise.allSettled(results.map((r) => (
    r.status === 'fulfilled' ? Notifications.cancelScheduledNotificationAsync(r.value) : Promise.resolve()
  )));
  throw failed.reason;
}
