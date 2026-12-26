import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQueries } from '@tanstack/react-query';
import { reflectionQuery, useChapters, useVerses, verseByKeyQuery } from '../../api/queries';
import type { Verse } from '../../api/types';
import { useBookmarks } from '../../state/bookmarks';
import { useLanguageCode } from '../../i18n/store';
import { useChildPhone } from '../../state/childPhone';
import { useReaderPosition } from '../../state/readerPosition';
import { useCurrentPrayerLocation } from '../prayer/location';
import { prayerDays, prayerScheduleSettings } from '../prayer/schedule';
import { usePrayerSettings } from '../prayer/settings';
import { useReaderSettings } from '../reader/readerSettings';
import { useUserHighlights } from '../reader/userHighlights';
import { translationForDisplay } from '../reader/VerseTile';
import {
  AYAH_OF_DAY_DAYS, ayahDatesToLoad, ayahKeysForDate, ayahKeysToLoad, chapterFromPath, type ReflectionRange, planAyahOfDay, rescheduleAyahOfDay, savedAyahKeys, useAyahOfDay,
} from './ayahOfDay';

const logFailure = (error: unknown) => {
  if (__DEV__) console.warn('Could not update the ayah of the day', error);
};

/**
 * Keeps the ayah-of-the-day notifications planned for the coming week: a short ayah from the chosen
 * source, after the chosen prayer or at the chosen time. Mounted once at the app root. While verses are
 * still loading the schedule is left alone; it is removed only when the switch is off.
 *
 * Saved ayat and "any ayah" are looked up one by one over the network (then kept). The surah being read
 * is always loaded too: a day whose ayah could not be fetched, or is too long, takes its ayah from there.
 * For the day's reflection, each date's reference is asked of the server first, then its ayat.
 */
export function useAyahOfDaySync() {
  const enabled = useAyahOfDay((s) => s.enabled);
  const phone = useChildPhone();
  const on = enabled && phone !== 'younger';
  const prayer = useAyahOfDay((s) => s.prayer);
  const after = useAyahOfDay((s) => s.after);
  const when = useAyahOfDay((s) => s.when);
  const time = useAyahOfDay((s) => s.time);
  const source = useAyahOfDay((s) => s.source);
  const chosenDays = useAyahOfDay((s) => s.days);
  const hideOnLock = useAyahOfDay((s) => s.hideOnLock);
  const showRef = useAyahOfDay((s) => s.showRef);
  const chapter = chapterFromPath(useReaderPosition((s) => s.lastReaderPath));
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(on ? chapter : 0, translationId);
  const chapters = useChapters();
  const surahName = chapters.data?.find((c) => c.id === chapter)?.nameSimple ?? '';
  const scheduleSettings = prayerScheduleSettings(usePrayerSettings(), useCurrentPrayerLocation());
  const language = useLanguageCode();
  // The day the lookups are worked out from; refreshed with each return to the app.
  const [opened, setOpened] = useState(() => ({ count: 0, at: new Date() }));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setOpened((o) => ({ count: o.count + 1, at: new Date() }));
    });
    return () => sub.remove();
  }, []);

  const bookmarks = useBookmarks((s) => s.items);
  const highlighted = useUserHighlights((s) => s.ayahs);
  const saved = savedAyahKeys(bookmarks.map((b) => b.verseKey), highlighted);
  const chapterList = chapters.data ?? [];
  const reflectionDates = on && source === 'reflection' ? ayahDatesToLoad(opened.at) : [];
  const reflectionLookups = useQueries({ queries: reflectionDates.map((date) => reflectionQuery(date)) });
  const reflections: Record<string, ReflectionRange> = {};
  reflectionLookups.forEach((q, i) => {
    if (q.data) reflections[reflectionDates[i]] = q.data;
  });
  const wanted = on && source !== 'reading' ? ayahKeysToLoad({ source, from: opened.at, saved, chapters: chapterList, reflections }) : [];
  const lookups = useQueries({ queries: wanted.map((k) => verseByKeyQuery(k, translationId)) });
  // A lookup that is waiting for the network (offline) or has failed is not waited for: that day falls back.
  const lookedUp = lookups.every((q) => !q.isLoading) && reflectionLookups.every((q) => !q.isLoading);
  const found = new Map<string, Verse>();
  lookups.forEach((q, i) => {
    if (q.data) found.set(wanted[i], q.data);
  });

  // Not ready while it is unknown whether this child's phone is a teenager's: change nothing until then.
  const ready = phone !== 'unknown' && !!verses.data && !!surahName && lookedUp;
  const key = JSON.stringify([
    on, ready, chapter, translationId, scheduleSettings, language, opened.count, prayer, after, chosenDays, hideOnLock, showRef,
    when, time, source, wanted, [...found.keys()],
  ]);
  const options = { when, prayer, after, time, source, days: chosenDays, hideOnLock, showRef };
  const latest = useRef({ on, ready, verses: verses.data, surahName, scheduleSettings, options, saved, chapterList, found, reflections });
  useEffect(() => {
    latest.current = { on, ready, verses: verses.data, surahName, scheduleSettings, options, saved, chapterList, found, reflections };
  });

  useEffect(() => {
    const cur = latest.current;
    if (!cur.on) {
      rescheduleAyahOfDay(null).catch(logFailure);
      return;
    }
    if (!cur.ready || !cur.verses) return;
    const now = new Date();
    let days: ReturnType<typeof prayerDays> = [];
    try {
      days = prayerDays(cur.scheduleSettings, now, AYAH_OF_DAY_DAYS);
    } catch (error) {
      logFailure(error);
    }
    rescheduleAyahOfDay(planAyahOfDay({
      now,
      prayerDays: days,
      verses: cur.verses,
      surahName: (n) => cur.chapterList.find((c) => c.id === n)?.nameSimple ?? '',
      meaningOf: (v) => translationForDisplay(v.translations[0]?.text ?? ''),
      options: cur.options,
      sourced: cur.options.source === 'reading' ? undefined : {
        keysFor: (date) => ayahKeysForDate({ source: cur.options.source, date, saved: cur.saved, chapters: cur.chapterList, reflections: cur.reflections }),
        verseOf: (k) => cur.found.get(k),
      },
    })).catch(logFailure);
  }, [key]);
}
