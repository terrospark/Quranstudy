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
/**
 * Where the ayah comes from: the surah being read, the ayat bookmarked or highlighted, the whole Quran,
 * or the day's reflection on Today (sent as its translation only, never the Arabic).
 */
export type AyahOfDaySource = 'reading' | 'saved' | 'any' | 'reflection';
export const AYAH_OF_DAY_SOURCES: readonly AyahOfDaySource[] = ['reading', 'saved', 'any', 'reflection'];
/** The day's reflection: a reference to one ayah or a few in a row, in one surah. */
export interface ReflectionRange { from: string; to: string }
/** A set time moves in quarter hours, the same shape the reminders use. */
export const AYAH_OF_DAY_TIME_STEP = 15;
const TIME = /^([01]\d|2[0-3]):(00|15|30|45)$/;
/** For a saved or any-ayah day, how many ayat in a row are tried before the day falls back to the surah being read. */
export const AYAH_OF_DAY_LOOKAHEAD = 4;
/** Days planned ahead. With reminders (<= 9) and prayer (<= 35) this stays under iOS's 64 pending notifications. */
export const AYAH_OF_DAY_DAYS = 7;
/** A meaning longer than this does not fit a notification; such ayat are passed over while "short ayahs only" is on. */
export const AYAH_OF_DAY_MAX_CHARS = 180;
/** What the notification carries: the meaning, the Arabic as fetched, or the Arabic above the meaning. */
export type AyahOfDayShow = 'both' | 'meaning' | 'arabic';
export const AYAH_OF_DAY_SHOWS: readonly AyahOfDayShow[] = ['both', 'meaning', 'arabic'];
/** 'soft' is the phone's own notification sound; 'silent' arrives without one. */
export type AyahOfDaySound = 'soft' | 'silent';
export const AYAH_OF_DAY_SOUNDS: readonly AyahOfDaySound[] = ['soft', 'silent'];
/** Where a tap lands: the ayah in the reader, its word-by-word sheet, or its tafsir. */
export type AyahOfDayOpens = 'reader' | 'words' | 'tafsir';
export const AYAH_OF_DAY_OPENS: readonly AyahOfDayOpens[] = ['reader', 'words', 'tafsir'];
/** With "no repeats" on, an ayah sent within this many days is passed over while another can be sent. */
export const AYAH_OF_DAY_NO_REPEAT_DAYS = 30;
/** A test notification arrives after this many seconds, so the person has time to leave the app: iOS shows nothing over an open app. */
export const AYAH_OF_DAY_TEST_SECONDS = 5;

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
  /** Only ayat whose meaning fits the notification whole. Off, a long meaning is cut short by the phone. */
  shortOnly: boolean;
  /** An ayah sent in the last 30 days is passed over while the source has another to send. */
  noRepeat: boolean;
  show: AyahOfDayShow;
  sound: AyahOfDaySound;
  opens: AyahOfDayOpens;
}

/** The choices added after the first version. The planner fills in any that its caller leaves out from the saved ones. */
export type AyahOfDayExtras = Pick<AyahOfDayOptions, 'shortOnly' | 'noRepeat' | 'show' | 'sound' | 'opens'>;
const EXTRA_KEYS = ['shortOnly', 'noRepeat', 'show', 'sound', 'opens'] as const satisfies readonly (keyof AyahOfDayExtras)[];
/** Options as the planner accepts them: the newer choices may be left out. */
export type AyahOfDayPlanOptions = Omit<AyahOfDayOptions, keyof AyahOfDayExtras> & Partial<AyahOfDayExtras>;

export const AYAH_OF_DAY_DEFAULTS: AyahOfDayOptions = {
  when: 'prayer',
  prayer: 'Fajr',
  after: AYAH_OF_DAY_AFTER_FAJR,
  time: '07:00',
  source: 'reading',
  days: [true, true, true, true, true, true, true],
  hideOnLock: false,
  showRef: true,
  // What everyone had before these could be chosen: short ayat, the meaning alone, the phone's sound, the reader.
  shortOnly: true,
  noRepeat: true,
  show: 'meaning',
  sound: 'soft',
  opens: 'reader',
};

interface AyahOfDayState extends AyahOfDayOptions {
  enabled: boolean;
  /** The ayah planned for each recent date ('YYYY-MM-DD' to ayah key), kept so "no repeats" can look back 30 days. */
  sent: Record<string, string>;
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
    shortOnly: p.shortOnly !== false,
    noRepeat: p.noRepeat !== false,
    show: AYAH_OF_DAY_SHOWS.includes(p.show as AyahOfDayShow) ? (p.show as AyahOfDayShow) : d.show,
    sound: AYAH_OF_DAY_SOUNDS.includes(p.sound as AyahOfDaySound) ? (p.sound as AyahOfDaySound) : d.sound,
    opens: AYAH_OF_DAY_OPENS.includes(p.opens as AyahOfDayOpens) ? (p.opens as AyahOfDayOpens) : d.opens,
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The saved record of what was sent; anything that is not a date pointing at an ayah key is dropped. */
export function savedSent(saved: unknown): Record<string, string> {
  const sent: Record<string, string> = {};
  if (typeof saved !== 'object' || saved === null) return sent;
  for (const [date, key] of Object.entries(saved)) {
    if (DATE.test(date) && typeof key === 'string' && VERSE_KEY.test(key)) sent[date] = key;
  }
  return sent;
}

/** The ayah-of-the-day notification: off until the person turns it on, with their choices. Kept on this device. */
export const useAyahOfDay = create<AyahOfDayState>()(
  persist(
    (set) => ({
      enabled: false,
      sent: {},
      ...AYAH_OF_DAY_DEFAULTS,
      days: [...AYAH_OF_DAY_DEFAULTS.days],
      setEnabled: (enabled) => set({ enabled }),
      setOptions: (options) => set(options),
      toggleDay: (day) => set((s) => ({ days: s.days.map((on, i) => (i === day ? !on : on)) })),
    }),
    {
      name: 'jariya.ayah-of-day',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        enabled: s.enabled, when: s.when, prayer: s.prayer, after: s.after, time: s.time, source: s.source, days: s.days,
        hideOnLock: s.hideOnLock, showRef: s.showRef, shortOnly: s.shortOnly, noRepeat: s.noRepeat, show: s.show, sound: s.sound,
        opens: s.opens, sent: s.sent,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...savedOptions(persisted),
        enabled: (persisted as { enabled?: unknown } | null)?.enabled === true,
        sent: savedSent((persisted as { sent?: unknown } | null)?.sent),
      }),
    },
  ),
);

/** The surah a saved reader path points at ("/reader/2?verse=5" gives 2), or Al-Fatihah. */
export function chapterFromPath(path: string | null | undefined): number {
  const n = Number(/^\/reader\/(\d+)/.exec(path ?? '')?.[1]);
  return Number.isInteger(n) && n >= 1 && n <= 114 ? n : 1;
}

export type AyahOfDayRoute =
  | `/reader/${number}?verse=${number}`
  | `/reader/ayah-words?key=${number}:${number}`
  | `/reader/tafsir?key=${number}:${number}`;

export interface AyahOfDayData {
  jariyaAyahOfDay: true;
  route: AyahOfDayRoute;
}

const ROUTE = /^\/reader\/(\d+\?verse=\d+|(ayah-words|tafsir)\?key=\d+:\d+)$/;

export const isAyahOfDayData = (v: unknown): v is AyahOfDayData => {
  const d = v as Partial<AyahOfDayData> | null | undefined;
  return d?.jariyaAyahOfDay === true && typeof d.route === 'string' && ROUTE.test(d.route);
};

/** What one notification says and does, before it is given a time. */
export interface AyahNotification {
  title: string;
  body: string;
  /** False arrives without a sound. */
  sound: boolean;
  data: AyahOfDayData;
}

export interface PlannedAyah extends AyahNotification {
  fireAt: Date;
  verseKey: string;
  /** The calendar day it was planned for, 'YYYY-MM-DD'. */
  date: string;
}

/** Where a tap on the notification for this ayah lands. */
export function ayahOfDayRoute(opens: AyahOfDayOpens, chapter: number, number: number): AyahOfDayRoute {
  if (opens === 'words') return `/reader/ayah-words?key=${chapter}:${number}`;
  if (opens === 'tafsir') return `/reader/tafsir?key=${chapter}:${number}`;
  return `/reader/${chapter}?verse=${number}`;
}

/**
 * The notification for one ayah under the person's choices. The Arabic is the verse's own fetched text,
 * passed on unchanged; an ayah that came without it falls back to its meaning. Nothing here writes Quran text.
 */
export function ayahNotification({ verse, meaning, surahName, options, lastNumber }: {
  verse: Pick<Verse, 'verseKey' | 'textUthmani'>;
  meaning: string;
  surahName: string;
  options: Pick<AyahOfDayOptions, 'hideOnLock' | 'showRef' | 'show' | 'sound' | 'opens'>;
  /** For a few ayat in a row (the day's reflection): the number of the last, so the reference names the range. */
  lastNumber?: number;
}): AyahNotification {
  const [chapter, number] = verse.verseKey.split(':').map(Number);
  const ref = lastNumber !== undefined && lastNumber > number ? copy.ayahRangeRef(surahName, number, lastNumber) : copy.ayahRef(surahName, number);
  const arabic = (verse.textUthmani ?? '').trim();
  const words = options.show === 'meaning' || !arabic ? meaning : options.show === 'arabic' ? arabic : `${arabic}\n${meaning}`;
  return {
    title: copy.ayahOfDayTitle,
    // Hidden: the words wait in the app, so nothing of the ayah shows on a locked phone.
    body: options.hideOnLock ? copy.ayahOfDayReady : options.showRef && surahName ? `${words}\n${ref}` : words,
    sound: options.sound !== 'silent',
    data: { jariyaAyahOfDay: true, route: ayahOfDayRoute(options.opens, chapter, number) },
  };
}

/** The ayah's meaning when it can be sent: never empty, and short enough while `shortOnly` is on. */
export function fittingMeaning(verse: Verse | undefined, meaningOf: (verse: Verse) => string, shortOnly: boolean): string | null {
  if (!verse) return null;
  const meaning = meaningOf(verse).trim();
  return meaning.length > 0 && (!shortOnly || meaning.length <= AYAH_OF_DAY_MAX_CHARS) ? meaning : null;
}

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
/** 0 is Sunday. The date is already the city's own calendar day. */
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mod = (n: number, m: number) => ((n % m) + m) % m;

const VERSE_KEY = /^([1-9]\d{0,2}):([1-9]\d{0,2})$/;

/** Every ayah key in a reflection, in order; nothing for a range that is malformed, crosses surahs or runs backwards. */
export function reflectionKeys(range: ReflectionRange | undefined): string[] {
  const from = range ? VERSE_KEY.exec(range.from) : null;
  const to = range ? VERSE_KEY.exec(range.to) : null;
  if (!from || !to || from[1] !== to[1]) return [];
  const [first, last] = [Number(from[2]), Number(to[2])];
  // The server sends at most 5; more than that is not a reflection.
  if (last < first || last - first >= 10) return [];
  return Array.from({ length: last - first + 1 }, (_, i) => `${from[1]}:${first + i}`);
}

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
export function ayahKeysForDate({ source, date, saved, chapters, reflections }: {
  source: AyahOfDaySource;
  /** YYYY-MM-DD. */
  date: string;
  saved: readonly string[];
  chapters: readonly { id: number; versesCount: number }[];
  /** The reflection of each date, for the 'reflection' source: its ayat are all sent together. */
  reflections?: Readonly<Record<string, ReflectionRange>>;
}): string[] {
  if (source === 'reflection') return reflectionKeys(reflections?.[date]);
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
export function ayahKeysToLoad({ source, from, days = AYAH_OF_DAY_DAYS, saved, chapters, reflections }: {
  source: AyahOfDaySource;
  from: Date;
  days?: number;
  saved: readonly string[];
  chapters: readonly { id: number; versesCount: number }[];
  reflections?: Readonly<Record<string, ReflectionRange>>;
}): string[] {
  const keys = new Set<string>();
  for (const date of ayahDatesToLoad(from, days)) {
    for (const key of ayahKeysForDate({ source, date, saved, chapters, reflections })) keys.add(key);
  }
  return [...keys];
}

/** The dates a week's plan can touch, from the day before `from` (the prayer city can be a day apart from this device). */
export function ayahDatesToLoad(from: Date, days = AYAH_OF_DAY_DAYS): string[] {
  const dates: string[] = [];
  for (let delta = -1; delta <= days; delta += 1) {
    dates.push(localDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + delta, 12)));
  }
  return dates;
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

interface PlanInput {
  now: Date;
  prayerDays: readonly PrayerDay[];
  verses: readonly Verse[];
  /** The name of the surah being read, or a lookup by surah number when ayat can come from other surahs. */
  surahName: string | ((chapter: number) => string);
  meaningOf: (verse: Verse) => string;
  options?: AyahOfDayPlanOptions;
  sourced?: { keysFor: (date: string) => readonly string[]; verseOf: (key: string) => Verse | undefined };
  /** What was sent on earlier dates, for "no repeats"; left out, the saved record is used. */
  sent?: Readonly<Record<string, string>>;
}

const extrasOf = (o: AyahOfDayExtras): AyahOfDayExtras => ({ shortOnly: o.shortOnly, noRepeat: o.noRepeat, show: o.show, sound: o.sound, opens: o.opens });

/** What the planner was last given, kept so a change to one of the newer choices can be planned again at once. */
let lastInput: PlanInput | null = null;

/**
 * One ayah per coming day. The ayah for a date depends only on the date and on what was sent before it,
 * so re-planning does not change it. From the surah being read, consecutive days walk through its ayat in
 * order. With `sourced` (saved ayat, or any ayah) a day takes the first offered ayah that is loaded and
 * fits, and falls back to the surah being read when none is, so a failed lookup never leaves a day empty.
 * With "no repeats" an ayah sent in the 30 days before a date is passed over while another can be sent;
 * a source with too few ayat repeats rather than sending nothing.
 * The meaning is whatever `meaningOf` reads from the fetched verse; nothing here writes Quran text.
 */
export function planAyahOfDay(input: PlanInput): PlannedAyah[] {
  lastInput = input;
  return plan(input);
}

function plan({ now, prayerDays, verses, surahName, meaningOf, options: given = AYAH_OF_DAY_DEFAULTS, sourced, sent }: PlanInput): PlannedAyah[] {
  const options: AyahOfDayOptions = { ...extrasOf(useAyahOfDay.getState()), ...given };
  const fitting = (verse: Verse | undefined) => {
    const meaning = fittingMeaning(verse, meaningOf, options.shortOnly);
    return verse && meaning !== null ? { verse, meaning } : null;
  };
  const pool = verses.map(fitting).filter((p) => p !== null);
  const seen = new Map(Object.entries(sent ?? useAyahOfDay.getState().sent));
  /** The ayat sent in the 30 days before a date. */
  const recentBefore = (date: string) => {
    const keys = new Set<string>();
    if (!options.noRepeat) return keys;
    const day = dayNumber(date);
    for (const [when, key] of seen) {
      const n = dayNumber(when);
      if (n < day && n >= day - AYAH_OF_DAY_NO_REPEAT_DAYS) keys.add(key);
    }
    return keys;
  };
  const planned: PlannedAyah[] = [];
  for (const slot of slots(now, prayerDays, options)) {
    if (!options.days[slot.day]) {
      // Nothing goes out on a day that is switched off, whatever an earlier plan held for it.
      seen.delete(slot.date);
      continue;
    }
    if (Number.isNaN(slot.fireAt.getTime()) || slot.fireAt.getTime() <= now.getTime()) continue;
    if (options.source === 'reflection' && sourced) {
      const day = reflectionDay(sourced, slot.date, meaningOf);
      if (day) {
        // The day's reflection, every ayah of it, as translation only: the same for everyone on that date,
        // so neither "short only" nor "no repeats" applies to it.
        const [chapter] = day.verse.verseKey.split(':').map(Number);
        const name = typeof surahName === 'function' ? surahName(chapter) : surahName;
        seen.set(slot.date, day.verse.verseKey);
        planned.push({
          fireAt: slot.fireAt, verseKey: day.verse.verseKey, date: slot.date,
          ...ayahNotification({ verse: day.verse, meaning: day.meaning, surahName: name, options: { ...options, show: 'meaning' }, lastNumber: day.lastNumber }),
        });
        continue;
      }
    }
    const recent = recentBefore(slot.date);
    // Only the ayah that was asked for: a verse under another key is never shown in its place.
    // A reflection goes whole or not at all (above): part of one is never sent alone.
    const offered = (options.source === 'reflection' ? [] : sourced?.keysFor(slot.date) ?? [])
      .map((key) => {
        const verse = sourced?.verseOf(key);
        return verse?.verseKey === key ? fitting(verse) : null;
      })
      .filter((p) => p !== null);
    const first = pool.length > 0 ? mod(dayNumber(slot.date), pool.length) : 0;
    // The surah's ayat from this date's place onward, wrapping round: the first not sent lately.
    const fresh = pool.map((_, i) => pool[(first + i) % pool.length]).find((p) => !recent.has(p.verse.verseKey));
    // A source with ayat to offer keeps to them, repeating one if it must; otherwise the surah being read.
    const pick = offered.find((p) => !recent.has(p.verse.verseKey)) ?? offered[0] ?? fresh ?? pool[first];
    if (!pick) continue;
    const { verse, meaning } = pick;
    const [chapter] = verse.verseKey.split(':').map(Number);
    const name = typeof surahName === 'function' ? surahName(chapter) : surahName;
    seen.set(slot.date, verse.verseKey);
    planned.push({ fireAt: slot.fireAt, verseKey: verse.verseKey, date: slot.date, ...ayahNotification({ verse, meaning, surahName: name, options }) });
  }
  return planned;
}

/**
 * A date's reflection when every one of its ayat has loaded with a translation: the first verse, the
 * translations joined in order, and the last ayah's number. Anything missing and the day falls back.
 */
function reflectionDay(
  sourced: NonNullable<PlanInput['sourced']>, date: string, meaningOf: (verse: Verse) => string,
): { verse: Verse; meaning: string; lastNumber: number } | null {
  const keys = sourced.keysFor(date);
  if (keys.length === 0) return null;
  const verses = keys.map((key) => sourced.verseOf(key));
  if (verses.some((v, i) => v?.verseKey !== keys[i])) return null;
  const meanings = (verses as Verse[]).map((v) => meaningOf(v).trim());
  if (meanings.some((m) => m.length === 0)) return null;
  return { verse: verses[0]!, meaning: meanings.join(' '), lastNumber: Number(keys[keys.length - 1].split(':')[1]) };
}

/** The record of what was sent after a plan is in place: the last 30 days up to today, and the days just planned. */
export function sentAfter(sent: Readonly<Record<string, string>>, planned: readonly Pick<PlannedAyah, 'date' | 'verseKey'>[], today: string): Record<string, string> {
  const last = dayNumber(today);
  const next: Record<string, string> = {};
  for (const [date, key] of Object.entries(sent)) {
    const n = dayNumber(date);
    if (n <= last && n >= last - AYAH_OF_DAY_NO_REPEAT_DAYS - 1) next[date] = key;
  }
  for (const p of planned) next[p.date] = p.verseKey;
  return next;
}

let queue: Promise<void> = Promise.resolve();

/** Replaces the planned ayah-of-the-day notifications; `null` or an empty plan removes them. Never prompts. */
export function rescheduleAyahOfDay(plan: readonly PlannedAyah[] | null): Promise<void> {
  // Switched off (or a child's device): nothing is left to plan again.
  if (plan === null) lastInput = null;
  const run = queue.then(() => apply(plan));
  queue = run.catch(() => undefined);
  return run;
}

async function apply(plan: readonly PlannedAyah[] | null): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    // A test that is still on its way is left alone.
    .filter((n) => n.content.data?.jariyaAyahOfDay === true && n.content.data?.jariyaAyahOfDayTest !== true)
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  if (!plan || plan.length === 0) return;
  if (!(await ensureNotificationPermission({ ask: false }))) return;
  await Promise.allSettled(plan.map((p) => Notifications.scheduleNotificationAsync({
    content: { title: p.title, body: p.body, sound: p.sound ? 'default' : false, data: { ...p.data } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt },
  })));
  useAyahOfDay.setState((s) => ({ sent: sentAfter(s.sent, plan, localDate(new Date())) }));
}

// A change to one of the newer choices is planned again here, from what the planner was last given.
useAyahOfDay.subscribe((s, prev) => {
  if (!lastInput || !s.enabled || EXTRA_KEYS.every((k) => s[k] === prev[k])) return;
  rescheduleAyahOfDay(plan({ ...lastInput, now: new Date(), options: { ...lastInput.options ?? AYAH_OF_DAY_DEFAULTS, ...extrasOf(s) }, sent: s.sent }))
    .catch(() => undefined);
});

/**
 * Sends one notification now-ish, as it will really look and sound. This is the one place besides the
 * switch that may ask iOS for permission. False when notifications are refused.
 */
export async function sendAyahOfDayTest(n: AyahNotification): Promise<boolean> {
  if (!(await ensureNotificationPermission({ ask: true }))) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: n.title, body: n.body, sound: n.sound ? 'default' : false, data: { ...n.data, jariyaAyahOfDayTest: true } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: AYAH_OF_DAY_TEST_SECONDS },
  });
  return true;
}
