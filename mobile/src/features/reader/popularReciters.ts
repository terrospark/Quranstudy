import type { Reciter, ReciterId, ReciterKind, ReciterSource } from '../../api/types';

/**
 * The reciters the picker offers: widely followed voices only, each once, and from whichever
 * source has word timings for them. Every Quran.com ayah reciter stays. The other sources add only
 * well-known reciters that Quran.com does not already have, so no name appears twice.
 */

/**
 * Quran.com full-surah recordings worth offering, each a reciter its ayah list lacks:
 * Bandar Baleela, Maher al-Muaiqly, Saad al-Ghamdi, Abdullah Abu Sharida, Ahmed Tahoun,
 * Hady Toure and Noreen Siddiq.
 */
export const POPULAR_QF_CHAPTER: ReadonlySet<number> = new Set([160, 159, 13, 175, 176, 172, 155]);

/**
 * Quran.com ayah reciters left out because their word timings are missing: Sudais has none, and
 * AbdulBaset's Mujawwad has none from surah 39 on. Both are offered from mp3quran.net instead.
 */
export const HIDDEN_QF_AYAH: ReadonlySet<number> = new Set([1, 3]);

/** Full-surah recordings the app's server holds ayah timings for; the other Quran.com ones have word timings. */
const AYAH_TIMED_QF_CHAPTER: ReadonlySet<number> = new Set([155]);

/**
 * Full-surah recordings that the chapter-reciter list leaves out but that the same
 * chapter-recitation endpoint serves in full: Hady Toure with word timings, Noreen Siddiq with
 * ayah timings.
 */
export const UNLISTED_QF_CHAPTER: readonly Reciter[] = [
  { id: 172, name: 'Hady Toure', style: 'Murattal', kind: 'chapter', source: 'qf' },
  { id: 155, name: 'Noreen Siddiq', style: 'ad-Duri', kind: 'chapter', source: 'qf' },
];

/** AlQuranCloud ayah editions: the one well-known reciter no word-timed source has. */
export const POPULAR_ALQURAN_CLOUD: ReadonlySet<string> = new Set(['ar.muhammadjibreel']);

/**
 * mp3quran.net read ids, with the spelling the picker shows (theirs is inconsistent). The app's
 * server adds word timings to every one of these, so all of them work in Word by word.
 */
export const POPULAR_MP3QURAN: ReadonlyMap<number, string> = new Map([
  [81, 'Fares Abbad'],
  [86, 'Nasser al-Qatami'],
  [12, 'Idris Abkar'],
  [20, 'Khalid al-Jalil'],
  [62, 'Abdullah al-Juhany'],
  [46, 'Salah Bukhatir'],
  [288, 'Mustafa Ismail'],
  [59, 'Abdullah al-Matrood'],
  [67, 'Abdulmohsen al-Qasim'],
  [43, 'Salah al-Budair'],
  [122, 'Mahmoud Ali al-Banna'],
  [60, 'Abdullah Basfar'],
  [74, 'Ali al-Hudhaify'],
  [109, 'Muhammad Ayyub'],
  // Quran.com's own recordings of these have timings that do not fit the audio in places (Ali
  // Jabir's belong to another reciter; the others run past the end of some surahs) or lack word
  // timings, so these are used.
  [76, 'Ali Jaber'],
  [92, 'Yasser ad-Dossari'],
  [24, 'Khalifah Al Tunaiji'],
  [5, 'Ahmed al-Ajmy'],
  [54, 'Abdur-Rahman as-Sudais'],
  [51, 'AbdulBaset AbdulSamad'],
  [245, 'Mansour al-Salemi'],
]);

type ReciterKey = { id: ReciterId; kind: ReciterKind; source: ReciterSource };

/**
 * Reciters that moved to a recording whose word timings fit it (and Yasser ad-Dossari's number
 * before the app's server moved to the Quran Foundation API). A pick saved under the old entry carries over.
 */
const MOVED_RECITERS: readonly (readonly [ReciterKey, ReciterKey])[] = [
  [{ id: 97, kind: 'chapter', source: 'qf' }, { id: 92, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 174, kind: 'chapter', source: 'qf' }, { id: 92, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 161, kind: 'chapter', source: 'qf' }, { id: 24, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 19, kind: 'chapter', source: 'qf' }, { id: 5, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 3, kind: 'ayah', source: 'qf' }, { id: 54, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 1, kind: 'ayah', source: 'qf' }, { id: 51, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 30, kind: 'chapter', source: 'mp3quran' }, { id: 13, kind: 'chapter', source: 'qf' }],
  [{ id: 217, kind: 'chapter', source: 'mp3quran' }, { id: 160, kind: 'chapter', source: 'qf' }],
  [{ id: 158, kind: 'chapter', source: 'qf' }, { id: 76, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 'ar.ahmedajamy', kind: 'ayah', source: 'alquranCloud' }, { id: 5, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 'ar.mahermuaiqly', kind: 'ayah', source: 'alquranCloud' }, { id: 159, kind: 'chapter', source: 'qf' }],
  [{ id: 'ar.abdullahbasfar', kind: 'ayah', source: 'alquranCloud' }, { id: 60, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 'ar.hudhaify', kind: 'ayah', source: 'alquranCloud' }, { id: 74, kind: 'chapter', source: 'mp3quran' }],
  [{ id: 'ar.muhammadayyoub', kind: 'ayah', source: 'alquranCloud' }, { id: 109, kind: 'chapter', source: 'mp3quran' }],
];

/** Where a saved reciter lives now: its replacement if it moved, otherwise itself. */
export function currentReciterKey(saved: ReciterKey): ReciterKey {
  const moved = MOVED_RECITERS.find(([from]) => from.id === saved.id && from.kind === saved.kind && from.source === saved.source);
  return moved ? moved[1] : saved;
}

/** Whether a saved or listed reciter is still one the picker offers. */
export function isPopularReciter(id: ReciterId, kind: ReciterKind, source: ReciterSource): boolean {
  if (source === 'alquranCloud') return typeof id === 'string' && POPULAR_ALQURAN_CLOUD.has(id);
  if (source === 'mp3quran') return typeof id === 'number' && POPULAR_MP3QURAN.has(id);
  if (kind === 'chapter') return typeof id === 'number' && POPULAR_QF_CHAPTER.has(id);
  return !(typeof id === 'number' && HIDDEN_QF_AYAH.has(id));
}

/**
 * How closely a reciter's audio can follow the text: `word` has word timings (Word by word offers
 * only these), `ayah` knows where each ayah starts, and `none` is one untimed recording per surah.
 */
export type ReciterTiming = 'word' | 'ayah' | 'none';

export function reciterTiming(id: ReciterId, kind: ReciterKind, source: ReciterSource): ReciterTiming {
  if (source === 'mp3quran') return 'word';
  if (source !== 'qf') return 'ayah';
  if (kind === 'ayah') return 'word';
  if (typeof id !== 'number') return 'none';
  if (AYAH_TIMED_QF_CHAPTER.has(id)) return 'ayah';
  return POPULAR_QF_CHAPTER.has(id) ? 'word' : 'none';
}
