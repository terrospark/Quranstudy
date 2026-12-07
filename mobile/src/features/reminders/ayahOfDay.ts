import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Verse } from '../../api/types';
import { copy } from '../../copy';
import { ensureNotificationPermission } from '../../notifications/permission';
import type { PrayerDay } from '../prayer/schedule';

/** Minutes after Fajr the ayah arrives. */
export const AYAH_OF_DAY_AFTER_FAJR = 15;
/** Days planned ahead. With reminders (<= 9) and prayer (<= 35) this stays under iOS's 64 pending notifications. */
export const AYAH_OF_DAY_DAYS = 7;
/** A meaning longer than this does not fit a notification; such ayat are passed over. */
export const AYAH_OF_DAY_MAX_CHARS = 180;

interface AyahOfDayState {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

/** Whether the ayah-of-the-day notification is on. Off until the person turns it on. Kept on this device. */
export const useAyahOfDay = create<AyahOfDayState>()(
  persist(
    (set) => ({ enabled: false, setEnabled: (enabled) => set({ enabled }) }),
    {
      name: 'jariya.ayah-of-day',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ enabled: s.enabled }),
      merge: (persisted, current) => ({ ...current, enabled: (persisted as { enabled?: unknown } | null)?.enabled === true }),
    },
  ),
);

/** The surah a saved reader path points at ("/reader/2?verse=5" gives 2), or Al-Fatihah. */
export function chapterFromPath(path: string | null | undefined): number {
  const n = Number(/^\/reader\/(\d+)/.exec(path ?? '')?.[1]);
  return Number.isInteger(n) && n >= 1 && n <= 114 ? n : 1;
}

export interface AyahOfDayData {
  jariyaAyahOfDay: true;
  route: `/reader/${number}?verse=${number}`;
}

export const isAyahOfDayData = (v: unknown): v is AyahOfDayData => {
  const d = v as Partial<AyahOfDayData> | null | undefined;
  return d?.jariyaAyahOfDay === true && typeof d.route === 'string' && /^\/reader\/\d+\?verse=\d+$/.test(d.route);
};

export interface PlannedAyah {
  fireAt: Date;
  verseKey: string;
  title: string;
  body: string;
  data: AyahOfDayData;
}

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/**
 * One short ayah per coming day, from the given surah. The ayah for a date depends only on the date,
 * so re-planning does not change it, and consecutive days walk through the surah's short ayat in order.
 * The meaning is whatever `meaningOf` reads from the fetched verse; nothing here writes Quran text.
 */
export function planAyahOfDay({ now, prayerDays, verses, surahName, meaningOf }: {
  now: Date;
  prayerDays: readonly PrayerDay[];
  verses: readonly Verse[];
  surahName: string;
  meaningOf: (verse: Verse) => string;
}): PlannedAyah[] {
  const pool = verses
    .map((verse) => ({ verse, meaning: meaningOf(verse).trim() }))
    .filter((p) => p.meaning.length > 0 && p.meaning.length <= AYAH_OF_DAY_MAX_CHARS);
  if (pool.length === 0) return [];
  const planned: PlannedAyah[] = [];
  for (const day of prayerDays.slice(0, AYAH_OF_DAY_DAYS)) {
    const fireAt = new Date(day.times.Fajr.getTime() + AYAH_OF_DAY_AFTER_FAJR * 60_000);
    if (fireAt.getTime() <= now.getTime()) continue;
    const { verse, meaning } = pool[((dayNumber(day.date) % pool.length) + pool.length) % pool.length];
    const [chapter, number] = verse.verseKey.split(':').map(Number);
    planned.push({
      fireAt,
      verseKey: verse.verseKey,
      title: copy.ayahOfDayTitle,
      body: `${meaning}\n${copy.ayahRef(surahName, number)}`,
      data: { jariyaAyahOfDay: true, route: `/reader/${chapter}?verse=${number}` },
    });
  }
  return planned;
}

let queue: Promise<void> = Promise.resolve();

/** Replaces the planned ayah-of-the-day notifications; `null` or an empty plan removes them. Never prompts. */
export function rescheduleAyahOfDay(plan: readonly PlannedAyah[] | null): Promise<void> {
  const run = queue.then(() => apply(plan));
  queue = run.catch(() => undefined);
  return run;
}

async function apply(plan: readonly PlannedAyah[] | null): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((n) => n.content.data?.jariyaAyahOfDay === true)
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  if (!plan || plan.length === 0) return;
  if (!(await ensureNotificationPermission({ ask: false }))) return;
  await Promise.allSettled(plan.map((p) => Notifications.scheduleNotificationAsync({
    content: { title: p.title, body: p.body, sound: 'default', data: { ...p.data } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt },
  })));
}
