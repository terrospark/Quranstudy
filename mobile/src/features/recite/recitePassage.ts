import type { AyahProgress } from '../../api/hifz';
import type { Verse } from '../../api/types';
import type { RecitePassage } from './useRecitePassage';

/** The most ayat one recitation asks for. A design choice, not data. */
export const MAX_PASSAGE_AYAT = 10;

export interface PassageRange {
  chapter: number;
  from: number;
  to: number;
}

/** What a learner with nothing marked is offered: Al-Fatihah, whole. */
const DEFAULT_PASSAGE: PassageRange = { chapter: 1, from: 1, to: 7 };

function parseKey(verseKey: string): { chapter: number; verse: number } | null {
  const [c, v] = verseKey.split(':').map(Number);
  return Number.isInteger(c) && Number.isInteger(v) && c > 0 && v > 0 ? { chapter: c, verse: v } : null;
}

/**
 * Chooses what to recite from the learner's own memorizing: it starts at the first ayah due
 * today, else the first one marked Learning, and runs on through the ayat after it that the
 * learner has marked Learning or Memorized.
 */
export function pickPassage(
  progress: readonly AyahProgress[],
  due: readonly string[],
  /**
   * A surah the learner chose: the passage stays inside it. With nothing there due or Learning it starts at the
   * first ayah they have memorized, and opens the surah when they know none of it.
   */
  surah?: { id: number; versesCount: number },
): PassageRange {
  const known = new Set(progress.filter((a) => a.status !== 'new').map((a) => a.verseKey));
  const inSurah = (k: { chapter: number; verse: number } | null): k is { chapter: number; verse: number } =>
    k !== null && (!surah || k.chapter === surah.id);
  const firstDue = due.map(parseKey).find(inSurah);
  const firstLearning = progress.filter((a) => a.status === 'learning').map((a) => parseKey(a.verseKey)).find(inSurah);
  // In a chosen surah with nothing due or Learning, its first memorized ayah; only a surah the learner
  // knows none of opens at its start.
  const firstKnown = surah
    ? progress
        .filter((a) => a.status !== 'new')
        .map((a) => parseKey(a.verseKey))
        .filter(inSurah)
        .sort((x, y) => x.verse - y.verse)[0]
    : undefined;
  const start = firstDue ?? firstLearning ?? firstKnown;
  if (!start && surah) return { chapter: surah.id, from: 1, to: Math.max(1, Math.min(MAX_PASSAGE_AYAT, surah.versesCount)) };
  if (!start) return DEFAULT_PASSAGE;
  let to = start.verse;
  while (to - start.verse + 1 < MAX_PASSAGE_AYAT && known.has(`${start.chapter}:${to + 1}`)) to += 1;
  return { chapter: start.chapter, from: start.verse, to };
}

/**
 * The words of the chosen ayat, each with its own audio. A word's text is the API's
 * `textUthmani` untouched. Null when any ayah of the range is not among `verses`.
 */
export function passageFromVerses(range: PassageRange, verses: readonly Verse[], surahName: string): RecitePassage | null {
  const ayat = verses
    .filter((v) => v.verseNumber >= range.from && v.verseNumber <= range.to)
    .map((v) => ({
      verseKey: v.verseKey,
      number: v.verseNumber,
      words: v.words
        .filter((w) => w.charType === 'word')
        .map((w) => ({
          text: w.textUthmani,
          key: `${v.verseKey}:${w.position}`,
          audioUrl: w.audioUrl,
          page: w.v2Page ?? w.pageNumber,
          // A glyph is only right in its own page's font, so without that page there is no glyph.
          codeV2: w.v2Page ? w.codeV2 : undefined,
        })),
    }));
  if (ayat.length !== range.to - range.from + 1) return null;
  return { ...range, surahName, ayat };
}
