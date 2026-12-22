import quranMeta from '../../api/quranMeta.json';
import type { FatihahJourney, JourneySurah } from '../../api/teacher';
import { copy } from '../../copy';
import { JOURNEY_VERSE_KEYS } from './journeyKeys';

/**
 * The short surahs most often recited in prayer after Al-Fātiḥah, learnt the same way (ADR 0029).
 * The server walks the same list (JOURNEY_SURAHS in ayahFrontier.ts) and decides what is open.
 */
export const PRAYER_SURAHS: readonly { chapter: number; ayahCount: number }[] = [
  { chapter: 112, ayahCount: 4 },
  { chapter: 113, ayahCount: 5 },
  { chapter: 114, ayahCount: 6 },
  { chapter: 108, ayahCount: 3 },
  { chapter: 103, ayahCount: 3 },
  { chapter: 110, ayahCount: 3 },
  { chapter: 109, ayahCount: 6 },
];

const KEYS: ReadonlySet<string> = new Set([
  ...JOURNEY_VERSE_KEYS,
  ...PRAYER_SURAHS.flatMap((s) => Array.from({ length: s.ayahCount }, (_, i) => `${s.chapter}:${i + 1}`)),
]);

/** Whether this ayah has a lesson of its own in the journey. */
export const isJourneyAyah = (verseKey: string): boolean => KEYS.has(verseKey);

export const chapterOf = (verseKey: string): number => Number(verseKey.split(':')[0]);
export const ayahOfKey = (verseKey: string): number => Number(verseKey.split(':')[1]);

const names = new Map(quranMeta.chapters.map((c) => [c.id, c.name_simple]));
export const surahName = (chapter: number): string => names.get(chapter) ?? copy.surahNumber(chapter);

/** Said when an ayah's lesson ends: Al-Fātiḥah lights up on its page, a surah is simply understood. */
export const ayahSetLine = (verseKey: string): string =>
  chapterOf(verseKey) === 1 ? copy.fatihahAyahSet(ayahOfKey(verseKey)) : copy.prayerAyahSet(ayahOfKey(verseKey));

export const doneCount = (surah: Pick<JourneySurah, 'ayahs'>): number => surah.ayahs.filter((a) => a.state === 'done').length;

const lastDone = (surah: JourneySurah): string =>
  surah.ayahs.reduce((latest, a) => (a.completedAt && a.completedAt > latest ? a.completedAt : latest), '');

/** The surah the Learner is in the middle of; with several begun, the one they sat with last. */
export function surahUnderWay(surahs: readonly JourneySurah[] | undefined): JourneySurah | null {
  const begun = (surahs ?? []).filter((s) => s.open && s.current !== null && doneCount(s) > 0);
  return begun.sort((a, b) => lastDone(b).localeCompare(lastDone(a)))[0] ?? null;
}

/**
 * The ayah to learn next: Al-Fātiḥah first, then on through a surah already begun. A surah is never
 * begun for the Learner, because only they know which one they recite.
 */
export const nextAyah = (journey: FatihahJourney | undefined): string | null =>
  journey ? (journey.current ?? surahUnderWay(journey.surahs)?.current ?? null) : null;
