/** The shape of the bundled Ḥiṣn al-Muslim (`hisn.generated.ts`, built by `scripts/build-hisn.ts`). */

export type PrayerSlot = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type AdhkarSlot = 'morning' | 'evening' | PrayerSlot;

/**
 * One piece of a dhikr. A `quran` part is only a verse reference (ADR 0023): it carries no
 * text and is drawn from the Mushaf. `fromWord` is a word position in ayah `from`, `toWord`
 * one in ayah `to` (QF positions, words only), for items that quote part of an ayah. A `basmala`
 * part is likewise only a marker, never typed Arabic.
 */
export type HisnPart =
  | { kind: 'text'; ar: string; en: string; translit: string | null }
  | { kind: 'quran'; chapter: number; from: number; to: number; fromWord?: number; toWord?: number }
  | { kind: 'read'; surahs: number[] } // item only names surahs to read (28:12)
  /**
   * The basmala before a surah the dhikr recites. It is Quran wording, so it carries no text: it is
   * drawn as the reader draws a surah's basmala, inside the frame of the `quran` part that follows.
   */
  | { kind: 'basmala' };

/** A number of repeats, or steps (e.g. [33, 33, 34]) counted one after another. */
export type HisnCount = number | number[];

/** Where the book took an item from ("Al-Bukhari 11/113; Muslim 4/2083"), per language (ADR 0025). */
export interface HisnSourceRef {
  en?: string;
  ar?: string;
}

export interface HisnItem {
  id: number; // hisnmuslim item ID
  count: HisnCount;
  countBySlot?: Partial<Record<AdhkarSlot, HisnCount>>; // 25:5 → { fajr: 3, maghrib: 3 }
  slots?: AdhkarSlot[]; // shown only in these slots: 27's morning-/evening-only items, 25's Fajr/Maghrib ones
  parts: HisnPart[];
  source?: HisnSourceRef;
}

/** `id` is the hisnmuslim chapter id; `book` is the chapter's number in the book. */
export interface HisnChapter {
  id: number;
  book: number;
  titleAr: string;
  titleEn: string;
  items: HisnItem[];
}
