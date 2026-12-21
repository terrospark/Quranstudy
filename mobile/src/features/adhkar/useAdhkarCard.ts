import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { copy } from '../../copy';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { progressKey, useAdhkar } from '../../state/adhkar';
import { cityForTimeZone, DEFAULT_CITY_ID } from '../prayer/cities';
import { usePrayerLocation } from '../prayer/location';
import { usePrayerSettings } from '../prayer/settings';
import { usePrayerData } from '../prayer/usePrayerData';
import { PRAYER_NAMES, wallTimeToInstant, type PrayerName, type PrayerTimesByName } from '../prayer/times';
import { HISN } from './hisn.generated';
import { adhkarDay, chapterById, chapterTitleEn, counterState, stepsFor, suggestAdhkar, visibleItems, type Suggestion, type SuggestionKind } from './logic';

export interface AdhkarCardState {
  /** "Morning adhkar · 4 of 26", "Morning adhkar done", or "132 chapters" for the whole book. */
  line: string;
  /** The book's name in the Interface Language. */
  title: string;
  /** The book's own Arabic name, set beside (or, in Arabic, instead of) the title. */
  titleAr: string;
  /** Every dhikr of the suggested chapter or slot is done today. */
  done: boolean;
  /** The interface is in Arabic: the book is called by its Arabic name alone. */
  ar: boolean;
  /** The interface reads right to left. */
  rtl: boolean;
  a11yLabel: string;
  /** Open the suggested chapter (the book, when nothing is suggested). */
  open(): void;
  /** Open the whole book. */
  openBook(): void;
  /** Open the whole book from a press and hold, with a buzz so the Learner feels the hold take. */
  holdBook(): void;
  /** What the card suggests: a time of day, the chapter last opened, or (nothing to go by) the book. */
  kind: SuggestionKind;
  /** The suggested part's own name ("Morning adhkar", a chapter's title); empty for the whole book. */
  name: string;
  /** The suggested part as a string of beads, one a dhikr; null when the card offers the whole book. */
  beads: { total: number; done: number } | null;
  /** Open the book's chapters from the portal button, with the tick of a button. */
  openChapters(): void;
}

const isDate = (v: unknown): v is Date => v instanceof Date && !Number.isNaN(v.getTime());

/**
 * Today's prayer times and clock as the card can use them: anything short of five real times is
 * none (no location yet, missing or broken fields), and a broken clock is the device's.
 *
 * The prayer feature keeps each time as the city's clock reading in a Date's UTC fields (see
 * `calculatePrayerTimes`), which is not a moment in time. They are turned into real moments here,
 * so they can be set against `now`: left as they are, a morning east of Greenwich reads as before
 * Fajr, and the card offers the adhkar for sleep.
 */
export function readPrayer(
  data: { times?: unknown; now?: unknown; location?: unknown } | null | undefined,
): { times: PrayerTimesByName | null; now: Date } {
  const raw = data?.times as Partial<Record<PrayerName, unknown>> | null | undefined;
  const wall = raw && PRAYER_NAMES.every((p) => isDate(raw[p])) ? (raw as PrayerTimesByName) : null;
  return { times: wall && asMoments(wall, timeZoneOf(data?.location)), now: isDate(data?.now) ? data.now : new Date() };
}

function timeZoneOf(location: unknown): string | null {
  const zone = (location as { timeZone?: unknown } | null | undefined)?.timeZone;
  return typeof zone === 'string' && zone !== '' ? zone : null;
}

/** The city's clock readings as real moments. With no zone to go by, or one the device does not know, there are no times. */
function asMoments(wall: PrayerTimesByName, timeZone: string | null): PrayerTimesByName | null {
  if (!timeZone) return null;
  try {
    const out = {} as PrayerTimesByName;
    for (const p of PRAYER_NAMES) {
      const moment = wallTimeToInstant(wall[p], timeZone);
      if (!isDate(moment)) return null;
      out[p] = moment;
    }
    return out;
  } catch {
    return null;
  }
}

/** The suggestion's name on the card: the slot's own words, or the chapter's title. */
function nameOf(s: Suggestion, ar: boolean): string {
  switch (s.kind) {
    case 'morning':
      return copy.adhkar.morning;
    case 'evening':
      return copy.adhkar.evening;
    case 'afterSalah':
      return copy.adhkar.afterSalah;
    case 'sleep':
      return copy.adhkar.sleep;
    default: {
      const ch = s.chapterId != null ? chapterById(s.chapterId) : undefined;
      if (!ch) return '';
      return ar ? ch.titleAr : chapterTitleEn(ch);
    }
  }
}

/**
 * The Today card's one line: which part of Ḥiṣn al-Muslim fits this moment (from the prayer
 * times), and how much of it is done today on this device. Shared by both Today screens.
 */
export function useAdhkarCard(): AdhkarCardState {
  const { times, now, approx } = useOwnPrayer();
  return useAdhkarCardAt(times, now, approx);
}

/**
 * Today's prayer times and clock for the card and the chapter screen, so both count progress under
 * the same adhkar day. `approx` is true when the times are a guess: the Learner has device location
 * on but no fix yet, so `resolvePrayerLocation` works a city in the phone's time zone ("… (approx.)").
 * That is near enough for the hours-wide morning, evening and sleep windows, never for the
 * 15 minutes after a prayer. Times are null for the bare London default (no one's own). It can
 * throw (prayer data out of reach): callers sit under `PrayerGuard` and fall back to no times.
 */
export function useOwnPrayer(): { times: PrayerTimesByName | null; now: Date; approx: boolean } {
  const prayer = readPrayer(usePrayerData());
  // A chosen city (device location off) or a live device fix makes the times the Learner's own.
  const chosenCity = usePrayerSettings((s) => s.useDeviceLocation === false);
  const cityId = usePrayerSettings((s) => s.cityId);
  const { deviceLocationActive } = usePrayerLocation();
  if (chosenCity || deviceLocationActive) return { times: prayer.times, now: prayer.now, approx: false };
  // Device location on, no fix: the city the Learner once chose, else one in the phone's time zone.
  const nearby = cityId !== DEFAULT_CITY_ID || cityForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone) != null;
  return nearby && prayer.times ? { times: prayer.times, now: prayer.now, approx: true } : { times: null, now: prayer.now, approx: false };
}

/**
 * The card for given prayer times (null: none to go by). The card's fallback uses this when the
 * prayer data cannot be had at all, so the book is still offered.
 */
export function useAdhkarCardAt(times: PrayerTimesByName | null, now: Date, approx = false): AdhkarCardState {
  const code = useLanguageCode();
  const lastOpened = useAdhkar((s) => s.lastOpened);
  const progress = useAdhkar((s) => s.progress);

  const ar = code === 'ar';
  const title = copy.adhkar.bookTitle;
  const titleAr = copy.adhkar.bookTitleAr;
  const s = suggestAdhkar(times, now, lastOpened, { approx });
  const ch = s.chapterId != null ? chapterById(s.chapterId) : undefined;

  const openBook = () => router.push('/adhkar');
  const holdBook = () => {
    void haptics.reveal();
    openBook();
  };
  const openChapters = () => {
    void haptics.select();
    openBook();
  };
  let line = copy.adhkar.chapters(HISN.length);
  let done = false;
  let open = openBook;
  let name = '';
  let beads: AdhkarCardState['beads'] = null;
  if (ch) {
    const items = visibleItems(ch, s.slot);
    const taps = progress[progressKey(adhkarDay(now, times), ch.id, s.slot)] ?? {};
    const finished = items.filter((i) => counterState(stepsFor(i, s.slot), taps[i.id] ?? 0).done).length;
    name = nameOf(s, ar);
    beads = items.length > 0 ? { total: items.length, done: finished } : null;
    done = items.length > 0 && finished === items.length;
    line = done ? copy.adhkar.slotDone(name) : `${name} · ${copy.adhkar.progress(finished, items.length)}`;
    const params = s.slot ? { id: String(ch.id), slot: s.slot } : { id: String(ch.id) };
    open = () => router.push({ pathname: '/adhkar/[id]', params });
  }

  // In Arabic the title is the Arabic name itself, so it is said once.
  const heading = ar ? titleAr : title;
  return {
    line,
    title,
    titleAr,
    done,
    ar,
    rtl: isRtl(code),
    a11yLabel: `${heading}${ar ? '،' : ','} ${line}`,
    open,
    openBook,
    holdBook,
    kind: s.kind,
    name,
    beads,
    openChapters,
  };
}
