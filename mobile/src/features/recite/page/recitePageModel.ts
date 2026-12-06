import type { Verse } from '../../../api/types';
import { isMushafLineCentered } from '../../reader/mushafCentredLines';
import type { RecitePassage } from '../useRecitePassage';

/** One word (or ayah-end medallion) on the printed page. */
export interface PageCell {
  key: string;
  /** The QCF V2 page-font glyphs; null when the API sent none (drawn from `text` instead). */
  glyph: string | null;
  text: string;
  verseKey: string;
  /** The ayah-end medallion. */
  end: boolean;
  /** The word's index in the passage being recited; null for words outside it and for medallions. */
  passageIndex: number | null;
  /** Belongs to an ayah of the passage (words and its medallions). */
  inPassage: boolean;
}

export interface PageLine {
  /** The printed line, 1 to 15; lines with no words (surah headers, basmalah) are absent. */
  number: number;
  centered: boolean;
  cells: PageCell[];
}

export interface PageModel {
  page: number;
  lines: PageLine[];
}

/**
 * The page as printed, line by line, with each passage word numbered as the session numbers it (reading order,
 * medallions skipped). Pure, so it is computed once per page and passage, not per render.
 */
export function recitePageModel(verses: readonly Verse[], page: number, passage: RecitePassage): PageModel {
  const index = new Map<string, number>();
  const passageAyat = new Set<string>();
  let n = 0;
  for (const ayah of passage.ayat) {
    passageAyat.add(ayah.verseKey);
    for (const w of ayah.words) index.set(w.key, n++);
  }
  const byLine = new Map<number, PageCell[]>();
  for (const v of verses) {
    for (const w of v.words) {
      if ((w.v2Page ?? w.pageNumber) !== page) continue;
      const key = `${v.verseKey}:${w.position}`;
      const end = w.charType === 'end';
      const cell: PageCell = {
        key,
        glyph: w.codeV2 ?? null,
        text: w.textUthmani,
        verseKey: v.verseKey,
        end,
        passageIndex: end ? null : (index.get(key) ?? null),
        inPassage: passageAyat.has(v.verseKey),
      };
      const line = byLine.get(w.lineNumber);
      if (line) line.push(cell);
      else byLine.set(w.lineNumber, [cell]);
    }
  }
  const lines = [...byLine.entries()]
    .sort(([a], [b]) => a - b)
    .map(([number, cells]) => ({ number, centered: isMushafLineCentered(page, number), cells }));
  return { page, lines };
}

/** The printed pages a passage's words sit on, in order. */
export function passagePages(passage: RecitePassage): number[] {
  const pages: number[] = [];
  for (const ayah of passage.ayat) {
    for (const w of ayah.words) if (w.page !== undefined && pages[pages.length - 1] !== w.page) pages.push(w.page);
  }
  return pages;
}
