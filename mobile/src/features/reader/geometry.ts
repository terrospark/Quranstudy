/**
 * The size of one word cell, worked out here rather than left to text measurement. On the
 * iPhone, measured Arabic lines came out shorter than they were drawn and rows overlapped, so
 * every height the cell needs is an explicit number.
 */
import type { Script } from './readerSettings';
import { arabicFace } from './script';
import { MAX_FONT_SCALE } from '../../theme/type';

export interface WordGeometry {
  arabicFont: number;
  arabicLine: number;
  translitFont: number;
  translitLine: number;
  glossFont: number;
  glossLine: number;
  glossLines: number;
  cellHeight: number;
  glossMaxWidth: number;
}

// Sized for someone still learning the letters: Arabic large enough to see every vowel mark,
// and room for a meaning to run to three lines rather than being cut off.
const ARABIC_BASE = 30;
const GLOSS_FONT = 14;
const GLOSS_LINE = 19;
const GLOSS_LINES = 3;
const TRANSLIT_FONT = 13;
const TRANSLIT_LINE = 18;
const CELL_PADDING = 10;
const GLOSS_MAX_WIDTH = 112;
/** The system text size counts up to this; beyond it the reader's own control takes over. */
export const SYSTEM_SCALE_CAP = MAX_FONT_SCALE;

/**
 * Mushaf page type snaps to a small ladder so a page never renders at a hair's-breadth
 * different size from the one before it. Snapping rounds down, so a page always still fits.
 */
export const MUSHAF_TYPE_STEP = 0.025;

export function snapMushafTypeScale(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) return MUSHAF_TYPE_STEP;
  return Math.floor(scale / MUSHAF_TYPE_STEP + 1e-6) * MUSHAF_TYPE_STEP;
}

/**
 * `fontScale` is the reader's text-size setting; `systemScale` is the device's text size
 * (`PixelRatio.getFontScale()`), capped at 200% and applied by hand, since the texts themselves
 * are told not to scale. `script` picks the Arabic face, whose glyphs differ in height.
 */
export function wordGeometry(
  fontScale: number,
  systemScale = 1,
  script: Script = 'uthmani',
  showGloss = true,
  translationScale = 1,
  showTransliteration = false,
): WordGeometry {
  const sys = Math.min(Math.max(systemScale, 0.5), SYSTEM_SCALE_CAP);
  const tScale = Math.min(Math.max(translationScale, 0.75), 1.6);
  const face = arabicFace(script);
  const arabicFont = ARABIC_BASE * fontScale * sys * face.sizeFactor;
  const arabicLine = arabicFont * face.lineRatio;
  const translitFont = TRANSLIT_FONT * sys * tScale;
  const translitLine = TRANSLIT_LINE * sys * tScale;
  const glossFont = GLOSS_FONT * sys * tScale;
  const glossLine = GLOSS_LINE * sys * tScale;
  return {
    arabicFont,
    arabicLine,
    translitFont,
    translitLine,
    glossFont,
    glossLine,
    glossLines: GLOSS_LINES,
    cellHeight: arabicLine + (showTransliteration ? translitLine : 0) + (showGloss ? glossLine * GLOSS_LINES : 0) + CELL_PADDING,
    glossMaxWidth: GLOSS_MAX_WIDTH * Math.max(fontScale, tScale) * sys,
  };
}
