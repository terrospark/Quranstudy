import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useLanguageCode } from '../../i18n/store';
import { localDay, useAdhkar } from '../../state/adhkar';
import { useChildPhone } from '../../state/childPhone';
import { useCurrentPrayerLocation } from '../prayer/location';
import { prayerDays, prayerScheduleSettings } from '../prayer/schedule';
import { usePrayerSettings } from '../prayer/settings';
import { PRAYER_NAMES } from '../prayer/times';
import {
  ADHKAR_OF_DAY_DAYS, planAdhkarOfDay, rescheduleAdhkarOfDay, setDone, useAdhkarOfDay,
} from './adhkarOfDay';

const logFailure = (error: unknown) => {
  if (__DEV__) console.warn('Could not update the adhkar of the day', error);
};

type Progress = Record<string, Record<number, number>>;

/** Which of today's sets are said right through, as one string: a change re-plans, a tap that finishes nothing does not. */
export function doneToday(progress: Progress, now: Date): string {
  const day = localDay(now);
  const done = [
    setDone(progress, day, 'morning', null) ? 'm' : '',
    setDone(progress, day, 'evening', null) ? 'e' : '',
    setDone(progress, day, 'sleep', null) ? 's' : '',
    ...PRAYER_NAMES.map((p) => (setDone(progress, day, 'afterSalah', p) ? p[0] : '')),
  ];
  return done.join('');
}

/**
 * Keeps the adhkar-of-the-day notifications planned for the coming week: one a day at most, at a
 * moment of that day's own choosing (see `pickForDay`). Mounted once at the app root. Off, or on a
 * younger child's device, the planned ones are taken away.
 */
export function useAdhkarOfDaySync() {
  const enabled = useAdhkarOfDay((s) => s.enabled);
  const seed = useAdhkarOfDay((s) => s.seed);
  const hydrated = useAdhkarOfDay((s) => s.hydrated);
  const phone = useChildPhone();
  const on = enabled && phone !== 'younger';
  // Switched on, but it is not known yet whether this child's phone is a teenager's: change nothing.
  const wait = enabled && phone === 'unknown';
  const scheduleSettings = prayerScheduleSettings(usePrayerSettings(), useCurrentPrayerLocation());
  const language = useLanguageCode();
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setOpened((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  const done = useAdhkar((s) => doneToday(s.progress, new Date()));

  const key = JSON.stringify([on, wait, hydrated, seed, scheduleSettings, language, opened, done]);
  const latest = useRef({ on, wait, hydrated, seed, scheduleSettings, language });
  useEffect(() => {
    latest.current = { on, wait, hydrated, seed, scheduleSettings, language };
  });

  useEffect(() => {
    const cur = latest.current;
    // Until saved choices are read back, the seed is not yet this install's own.
    if (!cur.hydrated || cur.wait) return;
    if (!cur.on) {
      rescheduleAdhkarOfDay(null).catch(logFailure);
      return;
    }
    const now = new Date();
    let days: ReturnType<typeof prayerDays> = [];
    try {
      days = prayerDays(cur.scheduleSettings, now, ADHKAR_OF_DAY_DAYS);
    } catch (error) {
      logFailure(error);
    }
    const today = localDay(now);
    const progress = useAdhkar.getState().progress;
    rescheduleAdhkarOfDay(planAdhkarOfDay({
      now,
      prayerDays: days,
      seed: cur.seed,
      language: cur.language,
      // Only today's sets can already be said; later days are always planned.
      isDone: (date, kind, prayer) => date === today && setDone(progress, date, kind, prayer),
    })).catch(logFailure);
  }, [key]);
}
