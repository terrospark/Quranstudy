import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useReminderDueCounts } from '../../api/reminderDue';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { useIsGuest } from '../../state/auth';
import { useIsChildDevice } from '../../state/childDevice';
import { useCurrentPrayerLocation } from '../prayer/location';
import { prayerDays, prayerScheduleSettings } from '../prayer/schedule';
import { usePrayerSettings } from '../prayer/settings';
import { isReminderData } from './content';
import { rescheduleReminders, type ReminderSchedule } from './notifications';
import { PORTION_DAYS, planReminders } from './plan';
import { remindersFor, useReminderPrefs } from './prefs';

function logFailure(error: unknown) {
  if (__DEV__) console.warn('Could not update reminders', error);
}

/**
 * Keeps the Daily Portion and Review reminders planned for the coming days. Mounted once at the app
 * root, so it re-plans whenever the app opens or returns to the foreground, and whenever the
 * Learner's reminder choices, prayer settings, portion state or due counts change. Reading today's
 * portion drops today's reminder at once.
 */
export function useReminderSync() {
  const learnerId = useActiveLearnerId();
  const isGuest = useIsGuest();
  const isChildDevice = useIsChildDevice();
  const prefs = useReminderPrefs((s) => remindersFor(s, learnerId));
  const prayer = usePrayerSettings();
  const location = useCurrentPrayerLocation();
  const eligible = !isGuest && !isChildDevice && !!learnerId && (prefs.portion.enabled || prefs.review.enabled);
  const portion = useDailyPortion(eligible ? learnerId : null);
  const due = useReminderDueCounts(learnerId, eligible && prefs.review.enabled);
  const [foregrounds, setForegrounds] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegrounds((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  const portionDoneToday = portion.data ? portion.data.today.completed : null;
  const hasPortion = !!portion.data?.settings;
  const scheduleSettings = prayerScheduleSettings(prayer, location);
  // Only a change in what the plan is built from reschedules; a re-render with the same data does not.
  const key = JSON.stringify([
    eligible ? learnerId : null,
    prefs,
    scheduleSettings,
    portionDoneToday,
    hasPortion,
    due,
    foregrounds,
  ]);
  const latest = useRef({ learnerId, eligible, prefs, scheduleSettings, portionDoneToday, hasPortion, due });
  useEffect(() => {
    latest.current = { learnerId, eligible, prefs, scheduleSettings, portionDoneToday, hasPortion, due };
  });

  useEffect(() => {
    const cur = latest.current;
    let next: ReminderSchedule = null;
    if (cur.eligible && cur.learnerId) {
      const now = new Date();
      next = {
        learnerId: cur.learnerId,
        plan: planReminders({
          now,
          prefs: cur.prefs,
          prayerDays: prayerDays(cur.scheduleSettings, now, PORTION_DAYS),
          portionDoneToday: cur.portionDoneToday,
          hasPortion: cur.hasPortion,
          due: cur.due,
        }),
      };
    }
    rescheduleReminders(next).catch(logFailure);
  }, [key]);
}

/**
 * Opens the screen a reminder points at when the Learner taps it, including the tap that launched
 * the app. `ready` holds the cold-start tap back until the navigator is mounted.
 */
export function useReminderTaps(ready = true) {
  const handled = useRef<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (cancelled || !response) return;
      const { identifier, content } = response.notification.request;
      if (!isReminderData(content.data)) return;
      // The launching tap can arrive both ways; open it once.
      const id = `${identifier}:${response.notification.date}`;
      if (handled.current === id) return;
      handled.current = id;
      router.push(content.data.route);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    if (ready) Notifications.getLastNotificationResponseAsync().then(open).catch(logFailure);
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [ready]);
}
