import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useChapters, useVerses } from '../../api/queries';
import { useLanguageCode } from '../../i18n/store';
import { useIsChildDevice } from '../../state/childDevice';
import { useReaderPosition } from '../../state/readerPosition';
import { useCurrentPrayerLocation } from '../prayer/location';
import { prayerDays, prayerScheduleSettings } from '../prayer/schedule';
import { usePrayerSettings } from '../prayer/settings';
import { useReaderSettings } from '../reader/readerSettings';
import { translationForDisplay } from '../reader/VerseTile';
import { AYAH_OF_DAY_DAYS, chapterFromPath, planAyahOfDay, rescheduleAyahOfDay, useAyahOfDay } from './ayahOfDay';

const logFailure = (error: unknown) => {
  if (__DEV__) console.warn('Could not update the ayah of the day', error);
};

/**
 * Keeps the ayah-of-the-day notifications planned for the coming week: a short ayah from the surah
 * last read, shortly after Fajr. Mounted once at the app root. While the surah's verses are still
 * loading the schedule is left alone; it is removed only when the switch is off.
 */
export function useAyahOfDaySync() {
  const enabled = useAyahOfDay((s) => s.enabled);
  const isChildDevice = useIsChildDevice();
  const on = enabled && !isChildDevice;
  const chapter = chapterFromPath(useReaderPosition((s) => s.lastReaderPath));
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(on ? chapter : 0, translationId);
  const chapters = useChapters();
  const surahName = chapters.data?.find((c) => c.id === chapter)?.nameSimple ?? '';
  const scheduleSettings = prayerScheduleSettings(usePrayerSettings(), useCurrentPrayerLocation());
  const language = useLanguageCode();
  const [foregrounds, setForegrounds] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegrounds((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  const ready = !!verses.data && !!surahName;
  const key = JSON.stringify([on, ready, chapter, translationId, scheduleSettings, language, foregrounds]);
  const latest = useRef({ on, ready, verses: verses.data, surahName, scheduleSettings });
  useEffect(() => {
    latest.current = { on, ready, verses: verses.data, surahName, scheduleSettings };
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
      surahName: cur.surahName,
      meaningOf: (v) => translationForDisplay(v.translations[0]?.text ?? ''),
    })).catch(logFailure);
  }, [key]);
}
