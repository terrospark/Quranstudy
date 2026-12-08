/**
 * Printed lines the Madinah Mushaf sets centred rather than justified — a surah's opening line,
 * the short lines of its last page. The fit defers to the print where it knows.
 *
 * Kept in its own import-free module: Memorize's page thumbnails need it at launch, and importing
 * it from MushafLines would pull in the reader and its ~3 MB of width tables.
 */
const CENTER_ALIGNED_LINES: Record<number, readonly number[]> = {
  255: [2],
  528: [9],
  534: [6],
  545: [6],
  586: [1],
  593: [2],
  594: [5],
  600: [10],
  602: [5, 15],
  603: [10, 15],
  604: [4, 9, 14, 15],
};

export function isMushafLineCentered(
  pageNumber: number,
  lineNumber: number,
) {
  return pageNumber === 1
    || pageNumber === 2
    || (CENTER_ALIGNED_LINES[pageNumber] ?? []).includes(lineNumber);
}
