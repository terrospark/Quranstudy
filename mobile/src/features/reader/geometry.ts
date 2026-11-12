/**
 * The size of one word cell, worked out here rather than left to text measurement. On the
 * iPhone, measured Arabic lines came out shorter than they were drawn and rows overlapped, so
 * every height the cell needs is an explicit number.
 */
export interface WordGeometry {
  arabicFont: number;
  arabicLine: number;
  glossFont: number;
  glossLine: number;
  glossLines: 2;
  cellHeight: number;
  glossMaxWidth: number;
}

const ARABIC_BASE = 27;
const ARABIC_LINE_RATIO = 2.1;
const GLOSS_FONT = 12.5;
const GLOSS_LINE = 16;
const GLOSS_LINES = 2;
const CELL_PADDING = 8;
const GLOSS_MAX_WIDTH = 110;

export function wordGeometry(fontScale: number): WordGeometry {
  const arabicFont = ARABIC_BASE * fontScale;
  const arabicLine = arabicFont * ARABIC_LINE_RATIO;
  return {
    arabicFont,
    arabicLine,
    glossFont: GLOSS_FONT,
    glossLine: GLOSS_LINE,
    glossLines: GLOSS_LINES,
    cellHeight: arabicLine + GLOSS_LINE * GLOSS_LINES + CELL_PADDING,
    glossMaxWidth: GLOSS_MAX_WIDTH * fontScale,
  };
}
