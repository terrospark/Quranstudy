import { t } from '../../i18n/store';
import { weekdayShortName } from '../../i18n/calendar';
import { copy } from '../../copy';
import { progressKey } from '../../state/adhkar';
import type { DailyPortionState } from '../../api/types';
import { HISN } from '../adhkar/hisn.generated';
import {
  CH_MORNING_EVENING, CH_SLEEP, adhkarDay, chapterById, counterState, stepsFor, visibleItems,
} from '../adhkar/logic';
import type { AdhkarSlot } from '../adhkar/types';
import type { PrayerDay } from '../prayer/schedule';
import { PRAYER_NAMES, formatPrayerTime, instantToWallTime, wallTimeToInstant, type PrayerName } from '../prayer/times';
import type { PortionHeroView } from '../today/usePortionHero';
import { prayerLabel } from '../today/todayText';

/**
 * What a home-screen widget shows from one moment on. The app writes the coming days' faces, already
 * in the Learner's language; the widget only draws the last one whose moment has passed. So a widget
 * nobody has fed for days still tells the truth: each list ends in a face that claims nothing.
 */
export interface Face {
  /** From when it holds, in epoch milliseconds; 0 for the first. */
  at: number;
  label: string;
  title: string;
  detail: string;
  /** The day's five prayers, for the wider widget. */
  rows?: { name: string; time: string; on: boolean }[];
  beads?: { total: number; done: number };
  /** How much of the portion is read, 0 to 1. */
  bar?: number;
  url: string;
}

export const PRAYER_WIDGET_DAYS = 7;
export const ADHKAR_WIDGET_DAYS = 3;

const TODAY = 'jariya://today';

const validDays = (days: PrayerDay[]) =>
  days.filter((d) => PRAYER_NAMES.every((p) => Number.isFinite(d.times[p].getTime())));

/**
 * One face a prayer, from the prayer before it. The weekday is printed and the word "next" is not:
 * Android may redraw a widget late, and "Asr, Thu 3:42 PM" is still true then. `days` is null when the
 * place is not known; the London default is nobody's own time.
 */
export function prayerFaces(days: PrayerDay[] | null, city: { name: string; timeZone: string }, now: Date): Face[] {
  const label = t('settingsPrayerTimes');
  if (!days) return [{ at: 0, label, title: t('prayerChooseCity'), detail: '', url: TODAY }];
  const clock = (instant: Date) => formatPrayerTime(instantToWallTime(instant, city.timeZone));
  const faces: Face[] = [];
  let from = 0;
  for (const day of validDays(days)) {
    for (const prayer of PRAYER_NAMES) {
      const instant = day.times[prayer];
      if (instant.getTime() <= now.getTime()) continue;
      const weekday = weekdayShortName(instantToWallTime(instant, city.timeZone).getUTCDay());
      faces.push({
        at: from,
        label: city.name,
        title: prayerLabel(prayer),
        detail: `${weekday} ${clock(instant)}`,
        rows: PRAYER_NAMES.map((p: PrayerName) => ({ name: prayerLabel(p), time: clock(day.times[p]), on: p === prayer })),
        url: TODAY,
      });
      from = instant.getTime();
    }
  }
  faces.push({ at: from, label, title: t('widgets.openApp'), detail: t('widgets.openHint'), url: TODAY });
  return faces;
}

type Progress = Record<string, Record<number, number>>;

/**
 * The part of the book each part of the day is for, with the same windows as the Today card. Only a
 * part's own name and count are ever here, never a dhikr or a chapter title: those can hold words of
 * the Quran, which a widget cannot draw in the Mushaf's own letters.
 */
export function adhkarFaces(days: PrayerDay[] | null, timeZone: string, progress: Progress, now: Date): Face[] {
  const label = copy.adhkar.bookTitle;
  const book = (at: number): Face => ({
    at, label, title: copy.adhkar.bookTitle, detail: copy.adhkar.chapters(HISN.length), url: 'jariya://adhkar',
  });
  const usable = validDays(days ?? []);
  if (usable.length === 0) return [book(0)];
  // The day the app itself counts a dhikr under: the phone's day, set against the city's own Fajr.
  // The two differ when the phone's zone is far from the city's.
  const countedDay = (at: number): string => {
    const moment = new Date(Math.max(at, now.getTime()));
    const cityDate = instantToWallTime(moment, timeZone).toISOString().slice(0, 10);
    return adhkarDay(moment, usable.find((d) => d.date === cityDate)?.times ?? null);
  };
  const part = (at: number, chapterId: number, slot: AdhkarSlot | null, title: string): Face => {
    const chapter = chapterById(chapterId);
    const items = chapter ? visibleItems(chapter, slot) : [];
    const taps = progress[progressKey(countedDay(at), chapterId, slot)] ?? {};
    const done = items.filter((i) => counterState(stepsFor(i, slot), taps[i.id] ?? 0).done).length;
    const all = items.length > 0 && done === items.length;
    return {
      at,
      label,
      title,
      detail: all ? t('done') : copy.adhkar.progress(done, items.length),
      beads: { total: items.length, done },
      url: `jariya://adhkar/${chapterId}${slot ? `?slot=${slot}` : ''}`,
    };
  };

  const all: Face[] = [part(0, CH_SLEEP, null, copy.adhkar.sleep)];
  for (const { times } of usable) {
    all.push(
      part(times.Fajr.getTime(), CH_MORNING_EVENING, 'morning', copy.adhkar.morning),
      book(times.Dhuhr.getTime()),
      part(times.Asr.getTime(), CH_MORNING_EVENING, 'evening', copy.adhkar.evening),
      part(times.Isha.getTime(), CH_SLEEP, null, copy.adhkar.sleep),
    );
  }
  // The last night has no known Fajr to end it, so it ends in the book a day after its own Fajr.
  all.push(book(usable[usable.length - 1].times.Fajr.getTime() + 24 * 60 * 60 * 1000));
  // Faces already over are dropped; the one that holds now is kept.
  const current = all.reduce((last, face, i) => (face.at <= now.getTime() ? i : last), 0);
  return all.slice(current);
}

/** The portion widget when nothing is known, or nothing may be said: signed out, or another Learner's. */
export const neutralPortion = (at = 0): Face => ({
  at, label: t('onboardingFlow.portionTitle'), title: t('widgets.openApp'), detail: t('widgets.openHint'), url: TODAY,
});

/** Midnight after the portion's day, where the Learner's day is counted. */
function endOfDay({ date }: { date: string }, timeZone: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return wallTimeToInstant(new Date(Date.UTC(y, m - 1, d + 1)), timeZone).getTime();
}

/**
 * Today's portion until its midnight, then nothing claimed. Null while it is not known, which leaves
 * the widget as it is. The weekday is printed because Android can be late to turn the face at midnight.
 * Never a name: a home screen is seen by others.
 */
export function portionFaces(state: DailyPortionState | undefined, view: PortionHeroView, now: Date): Face[] | null {
  if (!state || view.kind === 'hidden') return null;
  if (!state.settings || view.kind === 'unset') return [neutralPortion()];
  const ends = endOfDay(state.today, state.settings.timezone);
  if (!Number.isFinite(ends) || ends <= now.getTime()) return [neutralPortion()];
  const base = { at: 0, label: t('onboardingFlow.portionTitle'), url: TODAY };
  const weekday = weekdayShortName(new Date(`${state.today.date}T00:00:00Z`).getUTCDay());
  const dated = (text: string) => (text ? `${weekday} · ${text}` : weekday);
  let face: Face;
  if (view.kind === 'done') {
    face = { ...base, title: t('done'), detail: dated(view.read), bar: 1 };
  } else if (view.kind === 'open') {
    face = { ...base, title: view.amount, detail: dated(view.progressLabel), bar: view.goal > 0 ? Math.min(1, view.done / view.goal) : 0 };
  } else {
    const ahead = view.rows.reduce((a, b) => (b.fraction > a.fraction ? b : a));
    face = { ...base, title: ahead.label, detail: dated(ahead.progress), bar: Math.min(1, ahead.fraction) };
  }
  return [face, neutralPortion(ends)];
}
