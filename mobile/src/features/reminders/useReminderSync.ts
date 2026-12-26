import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from '../../navigation/router';
import { dateInTimeZone } from '../../api/dates';
import { useReminderDueCounts } from '../../api/reminderDue';
import { useActiveLearnerId, useDailyPortion, useMe } from '../../api/queries';
import { useAuth } from '../../state/auth';
import { useChildPhone } from '../../state/childPhone';
import { useLanguageCode } from '../../i18n/store';
import { useCurrentPrayerLocation } from '../prayer/location';
import { prayerDays, prayerScheduleSettings } from '../prayer/schedule';
import { usePrayerSettings } from '../prayer/settings';
import { isPortionDone } from '../river/fill';
import { isAdhkarOfDayData } from '../adhkar/adhkarOfDay';
import { isAyahOfDayData } from './ayahOfDay';
import { isQuranLockData, isReminderData } from './content';
import { rescheduleReminders, type ReminderSchedule } from './notifications';
import { PORTION_DAYS, planReminders } from './plan';
import { remindersFor, useReminderPrefs } from './prefs';

/** Prayer times for the planning window, or none if they cannot be worked out: the plan then has no prayer slots. */
function safePrayerDays(settings: ReturnType<typeof prayerScheduleSettings>, now: Date) {
  try {
    return prayerDays(settings, now, PORTION_DAYS);
  } catch (error) {
    logFailure(error);
    return [];
  }
}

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
  const me = useMe();
  const authState = useAuth((s) => s.state);
  const phone = useChildPhone();
  const mayRemind = phone === 'no' || phone === 'teen';
  const prefs = useReminderPrefs((s) => remindersFor(s, learnerId));
  const prayer = usePrayerSettings();
  const location = useCurrentPrayerLocation();
  // The notification text is written in the interface language when planned, so a change replans.
  const language = useLanguageCode();
  const anyOn = prefs.portion.enabled || prefs.review.enabled;
  const canRead = authState === 'in' && mayRemind && !!learnerId;
  const portion = useDailyPortion(canRead && prefs.portion.enabled ? learnerId : null);
  const due = useReminderDueCounts(learnerId, canRead && prefs.review.enabled);
  const [foregrounds, setForegrounds] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegrounds((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // 'unknown' is not 'off': while the session, the profile or the portion is still loading (or failed
  // to load) the schedule is left as it is. Reminders are cleared only when it is certain there should be none.
  // 'out' is not proof of a sign-out either: offline with an expired token, or when the session is slow
  // to load, auth reads 'out' too. A real sign-out cancels the reminders in resetSignedOutState.
  // A cached portion fetched on an earlier day (the app resumed after midnight, offline) says nothing
  // about today: plan as if today's portion is not read yet. Both dates come from the device clock.
  const tz = portion.data?.settings?.timezone;
  const portionStale = !!portion.data && dateInTimeZone(tz, new Date(portion.dataUpdatedAt)) !== dateInTimeZone(tz);
  let decision: 'skip' | 'clear' | 'plan';
  if (phone === 'younger') decision = 'clear';
  // A child's phone whose age is not loaded yet may be a teenager's, with reminders already planned.
  else if (phone === 'unknown') decision = 'skip';
  else if (authState !== 'in') decision = 'skip';
  // Prefs are per Learner, so until the profile is known `anyOn` only reflects the defaults.
  else if (!me.data) decision = 'skip';
  else if (!learnerId || !anyOn) decision = 'clear';
  else if (prefs.portion.enabled && !portion.isSuccess) decision = 'skip';
  else decision = 'plan';

  // The same check the Today card uses, so reading the portion offline drops today's reminder too.
  const portionDoneToday = portion.data ? (portionStale ? false : isPortionDone(portion.data)) : null;
  const hasPortion = !!portion.data?.settings;
  // Unknown is not off for the due counts either: while either count is missing (loading, offline,
  // errored) the Review reminders already scheduled are kept, and only the portion is re-planned.
  const reviewUnknown = prefs.review.enabled && (!due.today || !due.tomorrow);
  const scheduleSettings = prayerScheduleSettings(prayer, location);
  // Only a change in what the plan is built from reschedules; a re-render with the same data does not.
  const key = JSON.stringify([
    decision,
    decision === 'plan' ? [learnerId, prefs, scheduleSettings, portionDoneToday, hasPortion, due, reviewUnknown] : null,
    language,
    foregrounds,
  ]);
  const latest = useRef({ decision, learnerId, prefs, scheduleSettings, portionDoneToday, hasPortion, due, reviewUnknown });
  useEffect(() => {
    latest.current = { decision, learnerId, prefs, scheduleSettings, portionDoneToday, hasPortion, due, reviewUnknown };
  });

  useEffect(() => {
    const cur = latest.current;
    if (cur.decision === 'skip') return;
    let next: ReminderSchedule = null;
    if (cur.decision === 'plan' && cur.learnerId) {
      const now = new Date();
      const prefs = cur.reviewUnknown ? { ...cur.prefs, review: { ...cur.prefs.review, enabled: false } } : cur.prefs;
      next = {
        learnerId: cur.learnerId,
        ...(cur.reviewUnknown ? { keep: ['review' as const] } : {}),
        plan: planReminders({
          now,
          prefs,
          prayerDays: safePrayerDays(cur.scheduleSettings, now),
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
  const readyRef = useRef(ready);
  const pending = useRef<Notifications.NotificationResponse | null>(null);
  const open = useRef((response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const { identifier, content } = response.notification.request;
    const data: unknown = content.data;
    const route =
      isReminderData(data) || isAyahOfDayData(data) || isAdhkarOfDayData(data) || isQuranLockData(data)
        ? data.route
        : null;
    if (!route) return;
    // Before the navigator is up a tap cannot be routed: keep it until `ready`.
    if (!readyRef.current) {
      pending.current = response;
      return;
    }
    // The launching tap can arrive both ways; open it once.
    const id = `${identifier}:${response.notification.date}`;
    if (handled.current === id) return;
    router.push(route);
    handled.current = id;
  });

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open.current(r));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    readyRef.current = ready;
    if (!ready) return;
    let cancelled = false;
    const flushed = pending.current;
    pending.current = null;
    open.current(flushed);
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (!cancelled) open.current(r);
      })
      .catch(logFailure);
    return () => {
      cancelled = true;
    };
  }, [ready]);
}
