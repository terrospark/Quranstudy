/**
 * Adhkar of the day: at most one Ḥiṣn al-Muslim notification a day, off unless the person turns it
 * on. Each day picks one of the moments the book ties to the prayers (morning, evening, after a
 * prayer, before sleep) and a moment inside it. The pick comes from the date and a random number
 * kept on this install, so planning again never reshuffles a day, and no two people share a pattern.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { copy } from '../../copy';
import { ensureNotificationPermission } from '../../notifications/permission';
import { progressKey } from '../../state/adhkar';
import type { PrayerDay } from '../prayer/schedule';
import { PRAYER_NAMES, type PrayerName } from '../prayer/times';
import { CH_AFTER_SALAH, CH_MORNING_EVENING, CH_SLEEP, chapterById, counterState, stepsFor, visibleItems } from './logic';
import type { AdhkarSlot, PrayerSlot } from './types';

export type AdhkarOfDayKind = 'morning' | 'evening' | 'afterSalah' | 'sleep';
export const ADHKAR_OF_DAY_KINDS: readonly AdhkarOfDayKind[] = ['morning', 'evening', 'afterSalah', 'sleep'];
/** Days planned ahead: one notification each, so 7 of iOS's 64 (prayer 35 + reminders 9 + ayah 7 + 7 = 58). */
export const ADHKAR_OF_DAY_DAYS = 7;

const MIN = 60_000;
/** Each kind's window, in minutes from a prayer: [from, to]. */
const WINDOWS = {
  morning: [['Fajr', 15], ['Dhuhr', -30]],
  evening: [['Asr', 15], ['Maghrib', 0]],
  sleep: [['Isha', 30], ['Isha', 90]],
} as const satisfies Record<Exclude<AdhkarOfDayKind, 'afterSalah'>, readonly [readonly [PrayerName, number], readonly [PrayerName, number]]>;
const AFTER_SALAH: readonly [number, number] = [5, 20];

/**
 * The duas a notification may quote, by kind: hisnmuslim item ids whose words suit the moment (no
 * "reached the morning" in the evening) and read well cut short. Quran parts are never quoted (ADR 0023).
 */
export const DUA_LINES: Record<AdhkarOfDayKind, readonly number[]> = {
  morning: [78, 81, 82, 83, 86, 87, 88, 90, 94, 95],
  evening: [82, 83, 84, 86, 87, 88, 97, 98],
  afterSalah: [66, 69, 73],
  sleep: [102, 103, 104, 105, 108, 111],
};
/** Only after Fajr: 25:73 is the book's Fajr-only dua. */
const FAJR_ONLY = new Set([73]);

const MAX_LINE = 120;

/** FNV-1a: a small, stable hash, so a day's pick is the same on every run. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const unit = (s: string) => hash(s) / 2 ** 32;

export interface DayPick {
  kind: AdhkarOfDayKind;
  /** The prayer an after-salah day follows; null for the other kinds. */
  prayer: PrayerName | null;
  /** Where in the window: 0 its start, 1 its end. */
  at: number;
  /** Which of the kind's duas, as a 0–1 fraction. */
  dua: number;
}

export function pickForDay(date: string, seed: number): DayPick {
  const r = (what: string) => unit(`${date}|${seed}|${what}`);
  const kind = ADHKAR_OF_DAY_KINDS[Math.floor(r('kind') * ADHKAR_OF_DAY_KINDS.length)]!;
  const prayer = kind === 'afterSalah' ? PRAYER_NAMES[Math.floor(r('prayer') * PRAYER_NAMES.length)]! : null;
  return { kind, prayer, at: r('at'), dua: r('dua') };
}

/** The instants [from, to] a kind may arrive in on `day`. */
export function windowFor(kind: AdhkarOfDayKind, prayer: PrayerName | null, day: PrayerDay): [number, number] {
  if (kind === 'afterSalah') {
    const at = day.times[prayer ?? 'Fajr'].getTime();
    return [at + AFTER_SALAH[0] * MIN, at + AFTER_SALAH[1] * MIN];
  }
  const [[a, da], [b, db]] = WINDOWS[kind];
  return [day.times[a].getTime() + da * MIN, day.times[b].getTime() + db * MIN];
}

export function chapterAndSlot(kind: AdhkarOfDayKind, prayer: PrayerName | null): { chapterId: number; slot: AdhkarSlot | null } {
  switch (kind) {
    case 'morning':
    case 'evening':
      return { chapterId: CH_MORNING_EVENING, slot: kind };
    case 'sleep':
      return { chapterId: CH_SLEEP, slot: null };
    case 'afterSalah':
      return { chapterId: CH_AFTER_SALAH, slot: (prayer ?? 'Fajr').toLowerCase() as PrayerSlot };
  }
}

export type AdhkarRoute = `/adhkar/${number}` | `/adhkar/${number}?slot=${string}`;
export function adhkarRoute(kind: AdhkarOfDayKind, prayer: PrayerName | null): AdhkarRoute {
  const { chapterId, slot } = chapterAndSlot(kind, prayer);
  return slot ? `/adhkar/${chapterId}?slot=${slot}` : `/adhkar/${chapterId}`;
}

export interface AdhkarOfDayData {
  jariyaAdhkar: true;
  route: AdhkarRoute;
}
const ROUTE = /^\/adhkar\/(27\?slot=(morning|evening)|28|25\?slot=(fajr|dhuhr|asr|maghrib|isha))$/;
export const isAdhkarOfDayData = (v: unknown): v is AdhkarOfDayData => {
  const d = v as Partial<AdhkarOfDayData> | null | undefined;
  return d?.jariyaAdhkar === true && typeof d.route === 'string' && ROUTE.test(d.route);
};

/** Cuts a line at a word before `max`, with an ellipsis. */
function shorten(s: string, max = MAX_LINE): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,،;:.]+$/u, '')}…`;
}

/**
 * The opening words of a dua, clean enough for a lock screen: the book's brackets, quote marks and
 * counts ("(three times)", "[ten times]") are dropped, and it stops at the first of them after the
 * start. English for any interface but Arabic, which gets the dua's own Arabic.
 */
export function duaLine(itemId: number, language: string): string | null {
  for (const ch of [CH_AFTER_SALAH, CH_MORNING_EVENING, CH_SLEEP]) {
    const item = chapterById(ch)?.items.find((i) => i.id === itemId);
    const part = item?.parts.find((p) => p.kind === 'text');
    if (!part || part.kind !== 'text') continue;
    const raw = (language === 'ar' ? part.ar : part.en).replace(/\s+/g, ' ').trim();
    const opened = raw.replace(/^[\s(([‘'"“]+/u, '');
    const end = opened.search(/[()[\]‘’“”]/u);
    const line = (end < 0 ? opened : opened.slice(0, end)).replace(/[\s,،.:;]+$/u, '').trim();
    return line ? shorten(line) : null;
  }
  return null;
}

const PRAYER_LABEL = (p: PrayerName): string =>
  ({ Fajr: copy.prayerFajr, Dhuhr: copy.prayerDhuhr, Asr: copy.prayerAsr, Maghrib: copy.prayerMaghrib, Isha: copy.prayerIsha })[p];

export function titleFor(kind: AdhkarOfDayKind, prayer: PrayerName | null): string {
  switch (kind) {
    case 'morning':
      return copy.adhkar.morning;
    case 'evening':
      return copy.adhkar.evening;
    case 'sleep':
      return copy.adhkarOfDay.titleSleep;
    case 'afterSalah':
      return copy.adhkarOfDay.titleAfter(PRAYER_LABEL(prayer ?? 'Fajr'));
  }
}

/** The title and words a notification of this kind carries; `dua` (0–1) picks which dua. */
export function adhkarOfDaySample(kind: AdhkarOfDayKind, prayer: PrayerName | null, language: string, dua: number): { title: string; body: string } {
  const ids = DUA_LINES[kind].filter((id) => prayer === 'Fajr' || !FAJR_ONLY.has(id));
  const start = Math.floor(Math.min(Math.max(dua, 0), 0.999999) * ids.length);
  for (let k = 0; k < ids.length; k++) {
    const line = duaLine(ids[(start + k) % ids.length]!, language);
    if (line) return { title: titleFor(kind, prayer), body: language === 'ar' ? line : `“${line}”` };
  }
  return { title: titleFor(kind, prayer), body: copy.adhkarOfDay.note };
}

/** Whether a set has been said right through on `day` (progress as the adhkar store keeps it). */
export function setDone(progress: Record<string, Record<number, number>>, day: string, kind: AdhkarOfDayKind, prayer: PrayerName | null): boolean {
  const { chapterId, slot } = chapterAndSlot(kind, prayer);
  const ch = chapterById(chapterId);
  const taps = progress[progressKey(day, chapterId, slot)];
  if (!ch || !taps) return false;
  const items = visibleItems(ch, slot);
  return items.length > 0 && items.every((i) => counterState(stepsFor(i, slot), taps[i.id] ?? 0).done);
}

export interface PlannedAdhkar {
  date: string;
  fireAt: Date;
  title: string;
  body: string;
  data: AdhkarOfDayData;
}

export interface PlanInput {
  now: Date;
  prayerDays: readonly PrayerDay[];
  seed: number;
  language: string;
  /** A day whose chosen set is already done is skipped. */
  isDone?: (date: string, kind: AdhkarOfDayKind, prayer: PrayerName | null) => boolean;
}

/** The coming week's notifications: one per day at most, none already past, none for a set already said. */
export function planAdhkarOfDay({ now, prayerDays, seed, language, isDone }: PlanInput): PlannedAdhkar[] {
  const out: PlannedAdhkar[] = [];
  for (const day of prayerDays.slice(0, ADHKAR_OF_DAY_DAYS)) {
    const pick = pickForDay(day.date, seed);
    const [from, to] = windowFor(pick.kind, pick.prayer, day);
    if (!(to > from)) continue;
    const fireAt = new Date(Math.floor((from + pick.at * (to - from)) / MIN) * MIN);
    if (fireAt.getTime() < from) fireAt.setTime(fireAt.getTime() + MIN);
    if (fireAt.getTime() <= now.getTime() + MIN) continue;
    if (isDone?.(day.date, pick.kind, pick.prayer)) continue;
    const { title, body } = adhkarOfDaySample(pick.kind, pick.prayer, language, pick.dua);
    out.push({ date: day.date, fireAt, title, body, data: { jariyaAdhkar: true, route: adhkarRoute(pick.kind, pick.prayer) } });
  }
  return out;
}

interface AdhkarOfDayState {
  enabled: boolean;
  /** Kept on this install so each day's pick never changes, and differs from other people's. */
  seed: number;
  /** The person has been asked about it (at first run, or once afterwards); never asked again. */
  asked: boolean;
  /** True once saved choices have been read back; the one-time question waits for it. */
  hydrated: boolean;
  setEnabled: (enabled: boolean) => void;
  setAsked: (asked: boolean) => void;
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export const useAdhkarOfDay = create<AdhkarOfDayState>()(
  persist(
    (set) => ({
      enabled: false,
      seed: newSeed(),
      asked: false,
      hydrated: false,
      setEnabled: (enabled) => set({ enabled }),
      setAsked: (asked) => set({ asked }),
    }),
    {
      name: 'jariya.adhkarOfDay',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ enabled: s.enabled, seed: s.seed, asked: s.asked }),
      // Storage is untrusted: take each field only in its own shape.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Record<'enabled' | 'seed' | 'asked', unknown>>;
        return {
          ...current,
          enabled: p.enabled === true,
          asked: p.asked === true,
          seed: typeof p.seed === 'number' && Number.isInteger(p.seed) && p.seed >= 0 ? p.seed : current.seed,
        };
      },
      onRehydrateStorage: () => () => useAdhkarOfDay.setState({ hydrated: true }),
    },
  ),
);

/** Turns it on, asking the phone for notifications first. False (and still off) when refused. */
export async function turnOnAdhkarOfDay(): Promise<boolean> {
  const allowed = await ensureNotificationPermission({ ask: true });
  useAdhkarOfDay.setState({ enabled: allowed, asked: true });
  return allowed;
}

let queue: Promise<void> = Promise.resolve();

/** Replaces the scheduled adhkar notifications with `plan` (null or empty: removes them). */
export function rescheduleAdhkarOfDay(plan: readonly PlannedAdhkar[] | null): Promise<void> {
  const run = queue.then(() => apply(plan));
  queue = run.catch(() => undefined);
  return run;
}

async function apply(plan: readonly PlannedAdhkar[] | null): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((n) => n.content.data?.jariyaAdhkar === true)
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  if (!plan || plan.length === 0) return;
  if (!(await ensureNotificationPermission({ ask: false }))) return;
  await Promise.allSettled(plan.map((p) => Notifications.scheduleNotificationAsync({
    content: { title: p.title, body: p.body, sound: 'default', data: { ...p.data } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt },
  })));
}
