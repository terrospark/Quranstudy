import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Verse } from '../../api/types';
import { copy } from '../../copy';
import { ensureNotificationPermission } from '../../notifications/permission';
import type { PrayerDay } from '../prayer/schedule';
import type { PrayerName } from '../prayer/times';

/** Minutes after Fajr the ayah arrives, until the person chooses otherwise. */
export const AYAH_OF_DAY_AFTER_FAJR = 15;
/** The prayers the ayah can follow, and how long after. */
export const AYAH_OF_DAY_PRAYERS: readonly PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const AYAH_OF_DAY_AFTER: readonly number[] = [0, 15, 30, 60];
/** When it arrives: after a prayer, or at a clock time on this device. */
export type AyahOfDayWhen = 'prayer' | 'time';
export const AYAH_OF_DAY_WHEN: readonly AyahOfDayWhen[] = ['prayer', 'time'];
/** Where the ayah comes from: the surah being read, the ayat bookmarked or highlighted, or the whole Quran. */
export type AyahOfDaySource = 'reading' | 'saved' | 'any';
export const AYAH_OF_DAY_SOURCES: readonly AyahOfDaySource[] = ['reading', 'saved', 'any'];
/** A set time moves in quarter hours, the same shape the reminders use. */
export const AYAH_OF_DAY_TIME_STEP = 15;
const TIME = /^([01]\d|2[0-3]):(00|15|30|45)$/;
/** For a saved or any-ayah day, how many ayat in a row are tried before the day falls back to the surah being read. */
export const AYAH_OF_DAY_LOOKAHEAD = 4;
/** Days planned ahead. With reminders (<= 9) and prayer (<= 35) this stays under iOS's 64 pending notifications. */
export const AYAH_OF_DAY_DAYS = 7;
/** A meaning longer than this does not fit a notification; such ayat are passed over. */
export const AYAH_OF_DAY_MAX_CHARS = 180;

/** What the person chose for the ayah of the day. `days[0]` is Sunday. */
export interface AyahOfDayOptions {
  when: AyahOfDayWhen;
  prayer: PrayerName;
  after: number;
  /** 'HH:MM' on this device's clock, used while `when` is 'time'. */
  time: string;
  source: AyahOfDaySource;
  days: boolean[];
  /** The lock screen says only that the ayah is ready. */
  hideOnLock: boolean;
  /** The surah and ayah number are added under the meaning. */
  showRef: boolean;
}

export const AYAH_OF_DAY_DEFAULTS: AyahOfDayOptions = {
  when: 'prayer',
  prayer: 'Fajr',
  after: AYAH_OF_DAY_AFTER_FAJR,
  time: '07:00',
  source: 'reading',
  days: [true, true, true, true, true, true, true],
  hideOnLock: false,
  showRef: true,
};

interface AyahOfDayState extends AyahOfDayOptions {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  setOptions: (options: Partial<AyahOfDayOptions>) => void;
  toggleDay: (day: number) => void;
}

/** Saved choices are read back one by one; anything unexpected or missing (an older save) falls back to the default. */
export function savedOptions(saved: unknown): AyahOfDayOptions {
  const p = (saved ?? {}) as Partial<Record<keyof AyahOfDayOptions, unknown>>;
  const d = AYAH_OF_DAY_DEFAULTS;
  return {
    prayer: AYAH_OF_DAY_PRAYERS.includes(p.prayer as PrayerName) ? (p.prayer as PrayerName) : d.prayer,
    when: AYAH_OF_DAY_WHEN.includes(p.when as AyahOfDayWhen) ? (p.when as AyahOfDayWhen) : d.when,
    after: AYAH_OF_DAY_AFTER.includes(p.after as number) ? (p.after as number) : d.after,
    time: typeof p.time === 'string' && TIME.test(p.time) ? p.time : d.time,
    source: AYAH_OF_DAY_SOURCES.includes(p.source as AyahOfDaySource) ? (p.source as AyahOfDaySource) : d.source,
    days: Array.isArray(p.days) && p.days.length === 7 ? p.days.map((v) => v === true) : [...d.days],
    hideOnLock: p.hideOnLock === true,
    showRef: p.showRef !== false,
  };
}

/** The ayah-of-the-day notification: off until the person turns it on, with their choices. Kept on this device. */
export const useAyahOfDay = create<AyahOfDayState>()(
  persist(
    (set) => ({
      enabled: false,
      ...AYAH_OF_DAY_DEFAULTS,
      days: [...AYAH_OF_DAY_DEFAULTS.days],
      setEnabled: (enabled) => set({ enabled }),
      setOptions: (options) => set(options),
      toggleDay: (day) => set((s) => ({ days: s.days.map((on, i) => (i === day ? !on : on)) })),
    }),
    {
      name: 'jariya.ayah-of-day',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ enabled: s.enabled, when: s.when, prayer: s.prayer, after: s.after, time: s.time, source: s.source, days: s.days, hideOnLock: s.hideOnLock, showRef: s.showRef }),
      merge: (persisted, current) => ({
        ...current,
        ...savedOptions(persisted),
        enabled: (persisted as { enabled?: unknown } | null)?.enabled === true,
      }),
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
/** 0 is Sunday. The date is already the city's own calendar day. */
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mod = (n: number, m: number) => ((n % m) + m) % m;

const VERSE_KEY = /^([1-9]\d{0,2}):([1-9]\d{0,2})$/;

/** The bookmarked and highlighted ayat as one list in mushaf order, each once; anything that is not an ayah key is dropped. */
export function savedAyahKeys(...lists: readonly (readonly string[])[]): string[] {
  const keys = new Set<string>();
  for (const key of lists.flat()) {
    const m = VERSE_KEY.exec(key);
    if (m && Number(m[1]) <= 114) keys.add(key);
  }
  const parts = (key: string) => key.split(':').map(Number);
  return [...keys].sort((a, b) => parts(a)[0] - parts(b)[0] || parts(a)[1] - parts(b)[1]);
}

/** A step that shares no factor with 6236, so walking by it visits every ayah before any repeats. */
const ANY_AYAH_STEP = 2311;

/** The ayah at a position counted through the whole Quran (0 is 1:1), from the surah lengths the app already holds. */
function keyAtPosition(position: number, chapters: readonly { id: number; versesCount: number }[]): string | null {
  const total = chapters.reduce((sum, c) => sum + c.versesCount, 0);
  if (total <= 0) return null;
  let left = mod(position, total);
  for (const c of chapters) {
    if (left < c.versesCount) return `${c.id}:${left + 1}`;
    left -= c.versesCount;
  }
  return null;
}

/**
 * The ayat a source offers for one date, in the order they are tried: the first whose meaning fits the
 * notification is that day's ayah. It depends only on the date (and, for saved ayat, on what is saved),
 * and the next day starts one further along, so a week needs only a handful of ayat looked up.
 * 'reading' offers nothing here: it is planned from the surah's own verses.
 */
export function ayahKeysForDate({ source, date, saved, chapters }: {
  source: AyahOfDaySource;
  /** YYYY-MM-DD. */
  date: string;
  saved: readonly string[];
  chapters: readonly { id: number; versesCount: number }[];
}): string[] {
  const start = dayNumber(date);
  if (!Number.isFinite(start)) return [];
  const keys: string[] = [];
  const add = (key: string | null) => {
    if (key && !keys.includes(key)) keys.push(key);
  };
  for (let i = 0; i < AYAH_OF_DAY_LOOKAHEAD; i += 1) {
    if (source === 'saved' && saved.length > 0) add(saved[mod(start + i, saved.length)]);
    if (source === 'any') add(keyAtPosition((start + i) * ANY_AYAH_STEP, chapters));
  }
  return keys;
}

/** Every ayah a source may need for `days` dates from the day before `from` (the prayer city can be a day apart from this device). */
export function ayahKeysToLoad({ source, from, days = AYAH_OF_DAY_DAYS, saved, chapters }: {
  source: AyahOfDaySource;
  from: Date;
  days?: number;
  saved: readonly string[];
  chapters: readonly { id: number; versesCount: number }[];
}): string[] {
  const keys = new Set<string>();
  for (let delta = -1; delta <= days; delta += 1) {
    const date = localDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + delta, 12));
    for (const key of ayahKeysForDate({ source, date, saved, chapters })) keys.add(key);
  }
  return [...keys];
}

/** The coming days and the instant the ayah arrives on each, before the chosen weekdays are applied. */
function slots(now: Date, prayerDays: readonly PrayerDay[], options: AyahOfDayOptions): { date: string; day: number; fireAt: Date }[] {
  if (options.when === 'time') {
    // A clock time belongs to this device's own calendar, as it does for the reminders.
    const [hh, mm] = options.time.split(':').map(Number);
    return Array.from({ length: AYAH_OF_DAY_DAYS }, (_, delta) => {
      const fireAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, hh, mm);
      return { date: localDate(fireAt), day: fireAt.getDay(), fireAt };
    });
  }
  return prayerDays.slice(0, AYAH_OF_DAY_DAYS).map((day) => ({
    date: day.date,
    day: weekday(day.date),
    fireAt: new Date(day.times[options.prayer].getTime() + options.after * 60_000),
  }));
}

/**
 * One short ayah per coming day. The ayah for a date depends only on the date, so re-planning does not
 * change it. From the surah being read, consecutive days walk through its short ayat in order. With
 * `sourced` (saved ayat, or any ayah) a day takes the first offered ayah that is loaded and short enough,
 * and falls back to the surah being read when none is, so a failed lookup never leaves a day empty.
 * The meaning is whatever `meaningOf` reads from the fetched verse; nothing here writes Quran text.
 */
export function planAyahOfDay({ now, prayerDays, verses, surahName, meaningOf, options = AYAH_OF_DAY_DEFAULTS, sourced }: {
  now: Date;
  prayerDays: readonly PrayerDay[];
  verses: readonly Verse[];
  /** The name of the surah being read, or a lookup by surah number when ayat can come from other surahs. */
  surahName: string | ((chapter: number) => string);
  meaningOf: (verse: Verse) => string;
  options?: AyahOfDayOptions;
  sourced?: { keysFor: (date: string) => readonly string[]; verseOf: (key: string) => Verse | undefined };
}): PlannedAyah[] {
  const short = (verse: Verse | undefined) => {
    if (!verse) return null;
    const meaning = meaningOf(verse).trim();
    return meaning.length > 0 && meaning.length <= AYAH_OF_DAY_MAX_CHARS ? { verse, meaning } : null;
  };
  const pool = verses.map(short).filter((p) => p !== null);
  const planned: PlannedAyah[] = [];
  for (const slot of slots(now, prayerDays, options)) {
    if (!options.days[slot.day]) continue;
    if (Number.isNaN(slot.fireAt.getTime()) || slot.fireAt.getTime() <= now.getTime()) continue;
    let pick: { verse: Verse; meaning: string } | null = null;
    for (const key of sourced?.keysFor(slot.date) ?? []) {
      const verse = sourced?.verseOf(key);
      // Only the ayah that was asked for: a verse under another key is never shown in its place.
      pick = verse?.verseKey === key ? short(verse) : null;
      if (pick) break;
    }
    if (!pick && pool.length > 0) pick = pool[mod(dayNumber(slot.date), pool.length)];
    if (!pick) continue;
    const { verse, meaning } = pick;
    const [chapter, number] = verse.verseKey.split(':').map(Number);
    const name = typeof surahName === 'function' ? surahName(chapter) : surahName;
    planned.push({
      fireAt: slot.fireAt,
      verseKey: verse.verseKey,
      title: copy.ayahOfDayTitle,
      // Hidden: the words wait in the app, so nothing of the ayah shows on a locked phone.
      body: options.hideOnLock ? copy.ayahOfDayReady : options.showRef && name ? `${meaning}\n${copy.ayahRef(name, number)}` : meaning,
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
