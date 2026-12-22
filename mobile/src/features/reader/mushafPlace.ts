import { MUSHAF_CHROME, MUSHAF_FRAME, MUSHAF_SIDEWAYS_INK_ROOM, type MushafPageFit } from './mushafLayout';
import { lineStartsSurah } from './mushafPages';
import type { MushafLineItem } from './MushafLines';
import { followedVerseKey, type RecitationState } from './recitation';

/**
 * Where the lines of a printed page stand on a phone held sideways, and which one the page should
 * show. Offsets are from the top of the page, below the room kept for the header.
 */

/** Running head and frame, down to the inside of the frame. */
const PAGE_HEAD = MUSHAF_CHROME.compact.header + MUSHAF_CHROME.compact.headerGap - MUSHAF_FRAME.compact.vertical / 2;
/** Where the first line starts: also the room left above a line the page is scrolled to, with the controls away. */
export const SIDEWAYS_FIRST_LINE = PAGE_HEAD + MUSHAF_SIDEWAYS_INK_ROOM;

/** A line's top and foot. A line that opens a surah starts at the surah's own panel; `text` is where its words start. */
export interface LineSpan {
  top: number;
  text: number;
  bottom: number;
}

export function lineSpans(lines: readonly MushafLineItem[], fit: Pick<MushafPageFit, 'lineBox' | 'headerBox' | 'leading'>): LineSpan[] {
  const gap = fit.leading ?? 0;
  let y = SIDEWAYS_FIRST_LINE;
  return lines.map((line) => {
    const top = y;
    if (lineStartsSurah(line)) y += fit.headerBox + gap;
    const text = y;
    y += fit.lineBox + gap;
    return { top, text, bottom: text + fit.lineBox };
  });
}

/** The first line of this page the ayah stands on, or -1. */
export function lineOfAyah(lines: readonly MushafLineItem[], verseKey: string | null): number {
  return verseKey ? lines.findIndex((line) => line.verseKeys.includes(verseKey)) : -1;
}

/**
 * The line being recited: the said word's when the reciter is word-timed, else the ayah's first.
 * -1 when it is not on this page, and when the word said has gone on to the next page.
 */
export function recitedLine(lines: readonly MushafLineItem[], s: RecitationState, follows: boolean): number {
  const verseKey = followedVerseKey(s, follows);
  if (!verseKey) return -1;
  if (s.word === null || s.phase !== 'recitation') return lineOfAyah(lines, verseKey);
  return lines.findIndex((line) => line.tokens.some((token) => token.verseKey === verseKey && token.word.position === s.word));
}

/** The line the page opens on: the selected ayah's, else the recited one, else the opening ayah's, else -1 (the top). */
export function openingLine(
  lines: readonly MushafLineItem[],
  at: { selected: string | null; recitation: RecitationState; follows: boolean; opening: string | null },
): number {
  for (const line of [
    lineOfAyah(lines, at.selected),
    recitedLine(lines, at.recitation, at.follows),
    lineOfAyah(lines, followedVerseKey(at.recitation, at.follows)),
    lineOfAyah(lines, at.opening),
  ]) if (line >= 0) return line;
  return -1;
}
