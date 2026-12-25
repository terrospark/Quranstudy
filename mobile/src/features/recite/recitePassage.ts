import type { AyahProgress } from '../../api/hifz';
import type { Verse } from '../../api/types';
import { MADANI_EDITION, pageForLocation } from '../reader/mushafEditions';
import type { ReciteAmount } from './reciteChoice';
import type { RecitePassage } from './useRecitePassage';

/** The most ayat one recitation asks for. A design choice, not data. */
export const MAX_PASSAGE_AYAT = 10;

/** The most a learner can ask for themselves. Design choices, like the one above. */
export const MAX_CHOSEN_AYAT = 50;
export const MAX_CHOSEN_PAGES = 10;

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

export interface ChosenRange {
  range: PassageRange;
  /** What was really cut, never more than `max`. */
  count: number;
  /** The most this start allows, within its surah. */
  max: number;
}

/** The first ayah of `chapter` on a printed page that holds some of it. */
function firstAyahOnPage(chapter: number, page: number): number {
  const start = MADANI_EDITION.pageStarts[page - 1] ?? 0;
  return Math.floor(start / 1_000_000) === chapter ? Math.floor(start / 1000) % 1000 : 1;
}

/**
 * Cuts the amount the learner asked for, from where the suggestion starts. Ayat are counted from there,
 * known or not. Pages are whole printed pages: the first ayah of the surah on that page, to the last one
 * on the final page. Both stay inside the surah, so a surah that ends sooner gives less.
 */
export function applyAmount(suggested: PassageRange, amount: ReciteAmount, versesCount: number): ChosenRange {
  const { chapter } = suggested;
  const start = amount.from?.chapter === chapter ? amount.from.verse : suggested.from;
  const from = Math.max(1, Math.min(start, versesCount));
  const clamp = (max: number) => Math.max(1, Math.min(Math.floor(amount.count) || 1, max));
  if (amount.unit === 'ayat') {
    const max = Math.min(MAX_CHOSEN_AYAT, versesCount - from + 1);
    const count = clamp(max);
    return { range: { chapter, from, to: from + count - 1 }, count, max };
  }
  const page = pageForLocation(MADANI_EDITION, chapter, from);
  const last = pageForLocation(MADANI_EDITION, chapter, versesCount);
  const max = Math.min(MAX_CHOSEN_PAGES, last - page + 1);
  const count = clamp(max);
  const to = page + count > last ? versesCount : firstAyahOnPage(chapter, page + count) - 1;
  return { range: { chapter, from: firstAyahOnPage(chapter, page), to }, count, max };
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
