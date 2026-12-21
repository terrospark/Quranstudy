/** Pure rules for Ḥiṣn al-Muslim: which chapter to suggest, which items to show, how a tap counter steps. */
import { localDay, progressKey } from '../../state/adhkar';
import { PRAYER_NAMES, type PrayerName, type PrayerTimesByName } from '../prayer/times';
import { HISN } from './hisn.generated';
import type { AdhkarSlot, HisnChapter, HisnItem, PrayerSlot } from './types';

/** How long after a prayer starts the Today card suggests the after-salah adhkar. */
export const AFTER_SALAH_MS = 15 * 60_000;
export const CH_AFTER_SALAH = 25,
  CH_MORNING_EVENING = 27,
  CH_SLEEP = 28; // hisnmuslim ids

export type SuggestionKind = 'afterSalah' | 'morning' | 'evening' | 'sleep' | 'last' | 'book';
export interface Suggestion {
  kind: SuggestionKind;
  chapterId: number | null;
  slot: AdhkarSlot | null;
}


export function chapterById(id: number): HisnChapter | undefined {
  return HISN.find((c) => c.id === id);
}

/** A chapter's English title with a capital first letter: the source writes some in lower case ("supplications for when you wake up"). */
export function chapterTitleEn(ch: HisnChapter): string {
  return ch.titleEn.charAt(0).toLocaleUpperCase('en') + ch.titleEn.slice(1);
}

/**
 * What the Today card offers at `now`. The first 15 minutes of each prayer win; then morning
 * [Fajr, Dhuhr), evening [Asr, Isha), sleep from Isha through to Fajr, and between Dhuhr and Asr
 * the last opened chapter, else the whole book. Without prayer times: last chapter or the book.
 *
 * `opts.approx` says the times are a guess (a city in the phone's time zone, no location fix). The
 * morning, evening and sleep windows are hours wide, so they still hold; the 15-minute after-salah
 * window needs the real prayer time and is never offered.
 */
export function suggestAdhkar(
  times: PrayerTimesByName | null,
  now: Date,
  lastOpened: number | null,
  opts?: { approx?: boolean },
): Suggestion {
  if (times) {
    const t = now.getTime();
    for (const name of opts?.approx ? [] : PRAYER_NAMES) {
      const start = times[name].getTime();
      if (t >= start && t < start + AFTER_SALAH_MS) {
        return { kind: 'afterSalah', chapterId: CH_AFTER_SALAH, slot: name.toLowerCase() as PrayerSlot };
      }
    }
    const at = (name: PrayerName) => times[name].getTime();
    if (t >= at('Fajr') && t < at('Dhuhr')) return { kind: 'morning', chapterId: CH_MORNING_EVENING, slot: 'morning' };
    if (t >= at('Asr') && t < at('Isha')) return { kind: 'evening', chapterId: CH_MORNING_EVENING, slot: 'evening' };
    if (t >= at('Isha') || t < at('Fajr')) return { kind: 'sleep', chapterId: CH_SLEEP, slot: null };
  }
  if (lastOpened != null && chapterById(lastOpened)) return { kind: 'last', chapterId: lastOpened, slot: null };
  return { kind: 'book', chapterId: null, slot: null };
}

/**
 * The day a dhikr counts for: it begins at Fajr, so the night belongs to the day before (Before
 * sleep said at 22:00 is still done at 00:30). Without prayer times, the calendar day.
 */
export function adhkarDay(now: Date, times: PrayerTimesByName | null): string {
  if (times && now.getTime() < times.Fajr.getTime()) {
    return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  }
  return localDay(now);
}

/**
 * The items to show for `slot`: an item the book ties to certain times (chapter 27's morning-only
 * and evening-only ones, chapter 25's Fajr and Maghrib ones) drops out at the others. No slot
 * shows the whole chapter.
 */
export function visibleItems(ch: HisnChapter, slot: AdhkarSlot | null): HisnItem[] {
  if (!slot) return ch.items;
  return ch.items.filter((i) => !i.slots || i.slots.includes(slot));
}

/**
 * The half of the day an item is for, when the chapter is read whole (no slot chosen) and the book
 * limits the item to just one of morning or evening; null when it is said at both times, or a slot
 * is already chosen (the chapter then only holds what the Learner is reading for).
 */
export function onlySlot(item: HisnItem, slot: AdhkarSlot | null): AdhkarSlot | null {
  if (slot || !item.slots || item.slots.length !== 1) return null;
  return item.slots[0];
}

/** The counted steps of an item: the slot's own count if the book gives one, else its default. */
export function stepsFor(item: HisnItem, slot: AdhkarSlot | null): number[] {
  const count = (slot && item.countBySlot?.[slot]) || item.count;
  return Array.isArray(count) ? count : [count];
}

export interface CounterState {
  step: number; // 1-based
  steps: number;
  inStep: number;
  stepTarget: number;
  done: boolean;
}

/** Where `taps` leave a counter with these steps; taps past the total stay at done. */
export function counterState(steps: number[], taps: number): CounterState {
  const total = steps.reduce((a, b) => a + b, 0);
  let left = Math.min(Math.max(taps, 0), total);
  const done = left >= total;
  let step = 0;
  while (!done && left >= steps[step]!) left -= steps[step++]!;
  if (done) {
    step = steps.length - 1;
    left = steps[step]!;
  }
  return { step: step + 1, steps: steps.length, inStep: left, stepTarget: steps[step]!, done };
}

const PRAYER_SLOTS: readonly string[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] satisfies PrayerSlot[];

/**
 * The slot a chapter can be opened in, from an untrusted route param: morning or evening for
 * chapter 27, a prayer for chapter 25, none for any other chapter or anything else. No slot shows
 * the whole chapter with its default counts.
 */
export function slotFor(chapterId: number, raw: unknown): AdhkarSlot | null {
  if (typeof raw !== 'string') return null;
  if (chapterId === CH_MORNING_EVENING && (raw === 'morning' || raw === 'evening')) return raw;
  if (chapterId === CH_AFTER_SALAH && PRAYER_SLOTS.includes(raw)) return raw as PrayerSlot;
  return null;
}

/** The slots a day records adhkar for: chapter 27's morning and evening, nothing else. */
export function adhkarSlotFor(chapterId: number, slot: string | null): 'morning' | 'evening' | null {
  return chapterId === CH_MORNING_EVENING && (slot === 'morning' || slot === 'evening') ? slot : null;
}

/**
 * What finishing a chapter records on the day: the slot read, or both halves when all of chapter 27
 * was (no slot), since the whole chapter holds the morning and the evening adhkar. Nothing for other chapters.
 */
export function adhkarSlotsFor(chapterId: number, slot: string | null): ('morning' | 'evening')[] {
  if (chapterId !== CH_MORNING_EVENING) return [];
  if (slot === null) return ['morning', 'evening'];
  const one = adhkarSlotFor(chapterId, slot);
  return one ? [one] : [];
}

/**
 * The chapters read right through on `day` from the book itself (the whole chapter, no slot), in
 * ascending id order. A slot's own tally (this morning's, after this prayer's) is the card's to show.
 */
export function chaptersDone(progress: Record<string, Record<number, number>>, day: string): number[] {
  const prefix = `${day}:`;
  const out: number[] = [];
  for (const key of Object.keys(progress)) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    if (!/^\d+$/.test(rest)) continue;
    const ch = chapterById(Number(rest));
    const taps = progress[key];
    if (!ch || !taps || ch.items.length === 0) continue;
    if (ch.items.every((i) => counterState(stepsFor(i, null), taps[i.id] ?? 0).done)) out.push(ch.id);
  }
  return out.sort((a, b) => a - b);
}

/**
 * Whether chapter 27's morning and evening adhkar are each read right through on `day`: a slot is
 * done when every dhikr the book shows in it (`visibleItems`, at that slot's own counts) has been
 * counted to its end under `day:27:<slot>`. The book's row for the chapter shows both.
 */
export function slotsDone(progress: Record<string, Record<number, number>>, day: string): { morning: boolean; evening: boolean } {
  const ch = chapterById(CH_MORNING_EVENING);
  const done = (slot: 'morning' | 'evening') => {
    const taps = progress[progressKey(day, CH_MORNING_EVENING, slot)];
    if (!ch || !taps) return false;
    const items = visibleItems(ch, slot);
    return items.length > 0 && items.every((i) => counterState(stepsFor(i, slot), taps[i.id] ?? 0).done);
  };
  return { morning: done('morning'), evening: done('evening') };
}

/** The page a chapter opens at: its first dhikr not yet done today, or the first when all are. */
export function firstOpenIndex(items: HisnItem[], slot: AdhkarSlot | null, taps: Record<number, number>): number {
  const i = items.findIndex((item) => !counterState(stepsFor(item, slot), taps[item.id] ?? 0).done);
  return i < 0 ? 0 : i;
}

/** The two prayer times that decide morning from evening. */
export type PrayerTimesLike = Pick<PrayerTimesByName, 'Fajr' | 'Asr'>;

/**
 * Which half of chapter 27 to open first when no slot was asked for. With the day's prayer times
 * (true moments of today): evening from Asr until the next Fajr, morning from Fajr to Asr, so
 * after midnight and before Fajr is still evening. Without them, by the clock: evening from 15:00
 * until 04:00.
 */
export function slotByClock(times: PrayerTimesLike | null, now: Date): 'morning' | 'evening' {
  if (times) {
    const t = now.getTime();
    return t >= times.Asr.getTime() || t < times.Fajr.getTime() ? 'evening' : 'morning';
  }
  const hour = now.getHours();
  return hour >= 15 || hour < 4 ? 'evening' : 'morning';
}
