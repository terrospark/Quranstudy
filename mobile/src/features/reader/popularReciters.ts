import type { Reciter, ReciterId, ReciterKind, ReciterSource } from '../../api/types';

/**
 * The reciters the picker offers: widely followed voices only, each once. Every Quran.com
 * ayah reciter stays (they are the best-known and carry word timings). The other sources add only
 * well-known reciters that Quran.com does not already have, so no name appears twice.
 */

/** Quran.com full-surah recordings worth offering: Yasser ad-Dossari, Hady Toure and Noreen Siddiq. */
export const POPULAR_QF_CHAPTER: ReadonlySet<number> = new Set([174, 172, 155]);

/** The Quran.com full-surah recordings that come with word timings. */
const WORD_TIMED_QF_CHAPTER: ReadonlySet<number> = new Set([174, 172]);

/** Full-surah recordings the app's server holds ayah timings for (the rest play without highlighting). */
const AYAH_TIMED_QF_CHAPTER: ReadonlySet<number> = new Set([155]);

/**
 * Yasser ad-Dossari's number before the app's server moved to the Quran Foundation API, where he is
 * 174 (97 there is not found). A pick saved under the old number carries over.
 */
export const LEGACY_QF_CHAPTER_IDS: ReadonlyMap<number, number> = new Map([[97, 174]]);

/**
 * Full-surah recordings that the chapter-reciter list leaves out but that the same
 * chapter-recitation endpoint serves in full: Hady Toure with word timings, Noreen Siddiq with
 * ayah timings.
 */
export const UNLISTED_QF_CHAPTER: readonly Reciter[] = [
  { id: 172, name: 'Hady Toure', style: 'Murattal', kind: 'chapter', source: 'qf' },
  { id: 155, name: 'Noreen Siddiq', style: 'ad-Duri', kind: 'chapter', source: 'qf' },
];

/** AlQuranCloud ayah editions. */
export const POPULAR_ALQURAN_CLOUD: ReadonlySet<string> = new Set([
  'ar.abdullahbasfar',
  'ar.ahmedajamy',
  'ar.hudhaify',
  'ar.mahermuaiqly',
  'ar.muhammadayyoub',
  'ar.muhammadjibreel',
]);

/** mp3quran.net read ids, with the spelling the picker shows (theirs is inconsistent). */
export const POPULAR_MP3QURAN: ReadonlyMap<number, string> = new Map([
  [30, 'Saad al-Ghamdi'],
  [81, 'Fares Abbad'],
  [86, 'Nasser al-Qatami'],
  [12, 'Idris Abkar'],
  [20, 'Khalid al-Jalil'],
  [62, 'Abdullah al-Juhany'],
  [217, 'Bandar Baleela'],
  [46, 'Salah Bukhatir'],
  [288, 'Mustafa Ismail'],
  [59, 'Abdullah al-Matrood'],
  [67, 'Abdulmohsen al-Qasim'],
  [43, 'Salah al-Budair'],
  [76, 'Ali Jaber'],
  [122, 'Mahmoud Ali al-Banna'],
]);

/** Whether a saved or listed reciter is still one the picker offers. */
export function isPopularReciter(id: ReciterId, kind: ReciterKind, source: ReciterSource): boolean {
  if (source === 'alquranCloud') return typeof id === 'string' && POPULAR_ALQURAN_CLOUD.has(id);
  if (source === 'mp3quran') return typeof id === 'number' && POPULAR_MP3QURAN.has(id);
  if (kind === 'chapter') return typeof id === 'number' && POPULAR_QF_CHAPTER.has(id);
  return true;
}

/**
 * How closely a reciter's audio can follow the text: `word` has word timings (Word by word offers
 * only these), `ayah` knows where each ayah starts, and `none` is one untimed recording per surah.
 */
export type ReciterTiming = 'word' | 'ayah' | 'none';

export function reciterTiming(id: ReciterId, kind: ReciterKind, source: ReciterSource): ReciterTiming {
  if (source !== 'qf') return 'ayah';
  if (kind === 'ayah') return 'word';
  if (typeof id !== 'number') return 'none';
  if (WORD_TIMED_QF_CHAPTER.has(id)) return 'word';
  return AYAH_TIMED_QF_CHAPTER.has(id) ? 'ayah' : 'none';
}
