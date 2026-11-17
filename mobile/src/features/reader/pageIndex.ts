import type { Chapter } from '../../api/types';

export const MUSHAF_PAGE_COUNT = 604;
export const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  202, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
] as const;

export function clampMushafPage(page: number): number {
  return Math.min(MUSHAF_PAGE_COUNT, Math.max(1, Math.trunc(page) || 1));
}

export function pagerWindow(page: number, radius = 2): number[] {
  const current = clampMushafPage(page);
  const extent = Math.max(0, Math.trunc(radius));
  return Array.from(
    { length: Math.min(MUSHAF_PAGE_COUNT, current + extent) - Math.max(1, current - extent) + 1 },
    (_, i) => Math.max(1, current - extent) + i,
  );
}

/** Horizontal gesture direction is explicit: in RTL, a leftward swipe advances. */
export function pageForRtlSwipe(page: number, deltaX: number): number {
  return clampMushafPage(page + (deltaX < 0 ? 1 : deltaX > 0 ? -1 : 0));
}

/** With an inverted horizontal FlatList, index zero is the RTL leading page. */
export function pageForRtlIndex(index: number): number {
  return clampMushafPage(Math.trunc(index) + 1);
}

/** In an inverted horizontal FlatList, content offset still advances through data indices. */
export function rtlOffsetForPage(page: number, pageWidth: number): number {
  return (clampMushafPage(page) - 1) * pageWidth;
}

/** Resolve the nearest page at a horizontal content offset for the inverted list above. */
export function pageForRtlOffset(offset: number, pageWidth: number): number {
  return pageForRtlIndex(Math.round(offset / Math.max(1, pageWidth)));
}

export function leadingChapterForPage(page: number, chapters: readonly Chapter[] = []): number {
  const current = clampMushafPage(page);
  const starts = chapters
    .filter((chapter) => Number.isInteger(chapter.firstPage) && chapter.firstPage > 0)
    .sort((a, b) => a.firstPage - b.firstPage);
  if (!starts.length) {
    if (current === 1) return 1;
    if (current === 2) return 2;
    if (current === 604) return 114;
    return 0;
  }
  return [...starts].reverse().find((chapter) => chapter.firstPage <= current)?.id ?? 1;
}

export function juzForPage(page: number): number {
  const current = clampMushafPage(page);
  for (let i = JUZ_START_PAGES.length - 1; i >= 0; i -= 1) {
    if (current >= JUZ_START_PAGES[i]!) return i + 1;
  }
  return 1;
}

export interface GeometryBand {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ProportionalWord {
  location: string;
  verseKey: string;
  text: string;
  lineNumber: number;
}

export interface ProportionalWordBox extends ProportionalWord {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Scan word boxes are estimates, not measured glyph coordinates. Quran Foundation line numbers
 * select the detected ink band; character counts distribute words RTL across its usable width.
 */
export function proportionalWordBoxes(
  words: readonly ProportionalWord[],
  bands: readonly GeometryBand[],
): ProportionalWordBox[] {
  const grouped = new Map<number, ProportionalWord[]>();
  for (const word of words) {
    if (!word.location || word.lineNumber < 1 || !word.text.trim()) continue;
    grouped.set(word.lineNumber, [...(grouped.get(word.lineNumber) ?? []), word]);
  }
  const boxes: ProportionalWordBox[] = [];
  for (const [lineNumber, lineWords] of grouped) {
    const band = bands[lineNumber - 1];
    if (!band || band.right <= band.left || band.bottom <= band.top) continue;
    const lengths = lineWords.map((word) => Math.max(1, [...word.text].length));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let right = band.right;
    lineWords.forEach((word, i) => {
      const width = (band.right - band.left) * (lengths[i]! / total);
      const left = Math.max(band.left, right - width);
      boxes.push({
        ...word,
        left,
        top: band.top,
        width: Math.min(width, band.right - left),
        height: band.bottom - band.top,
      });
      right = left;
    });
  }
  return boxes;
}

export function shouldAutoTurn(currentPage: number, playingPage: number | null, isPlaying: boolean): boolean {
  return isPlaying && playingPage !== null && clampMushafPage(playingPage) !== clampMushafPage(currentPage);
}
