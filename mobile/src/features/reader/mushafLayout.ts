/**
 * The printed Mushaf is a 15-line grid on a fixed measure. This module turns measured word
 * widths into that grid: one font size for the page, a justified or centred line, and the leading
 * that gives a short page the same block as a full one.
 *
 * Everything here is pure arithmetic on widths measured once at `MUSHAF_MEASURE_SIZE`. Text
 * advances scale linearly with the font size, so a page can be laid out for any screen without
 * asking the text engine to lay it out again.
 */

/** Words are measured at this size once, then scaled down arithmetically. */
export const MUSHAF_MEASURE_SIZE = 100;

/** The print's page is a 15-line grid, every page. */
export const MUSHAF_GRID_LINES = 15;

/**
 * Natural word space, as a fraction of the font size. Measured from the quran.com reference
 * pages: the gap between words is ~14% of the glyph height, and this font's ink height is
 * ~1.36x its size, so gap ~= 0.19 * fontSize. Justification then spreads only the small
 * remainder, giving the even, tight gaps of the printed page.
 */
export const MUSHAF_WORD_GAP_RATIO = 0.19;

/** Room between lines, as a fraction of the line box, when a page has fewer than 15 lines. */
export const MUSHAF_LEADING_RATIO = 0.08;

/** Longest leading used to fill a short page before the group is centred instead. */
const MAX_LEADING_RATIO = 0.6;

/**
 * A surah's panel — its ornamental banner and the basmala — is set in the grid's own units, so a
 * page that opens a surah sets its lines in the room the print leaves for the panel instead of
 * overflowing the page.
 */
export const MUSHAF_HEADER_UNITS = 2.8;

/** One printed line: its words' widths at `MUSHAF_MEASURE_SIZE`. */
export interface MushafLineInput {
  key: string;
  widths: readonly number[];
  /** Set by the print rather than by the fit — a surah's opening or closing line. */
  centered?: boolean;
}

export interface MushafFitInput {
  lines: readonly MushafLineInput[];
  /** Surah panels above the lines; each takes `MUSHAF_HEADER_UNITS` of the grid. */
  headers?: number;
  /** Width of the text column, in points. */
  availableWidth: number;
  /** Height of the text block, in points. Omit to fit on width alone. */
  availableHeight?: number;
  /** Lines the grid reserves, whatever this page carries. */
  gridLines?: number;
  /** The face's line height, as a multiple of the font size. */
  lineRatio: number;
  minFontSize?: number;
  maxFontSize?: number;
}

export interface MushafLineFit {
  key: string;
  /** Final word space for the line, in points — justification changes only this, never glyphs. */
  gap: number;
  /** `justify` sets both margins flush; `center` keeps natural spacing. */
  align: 'justify' | 'center';
  /** Width of the line's word ink at the fitted font size, before word spaces. */
  naturalWidth: number;
  /** Room left over after the natural gap, in points. */
  slack: number;
  /**
   * Horizontal scale for the word surfaces. Always 1 in the new gap-based justification:
   * glyphs are never stretched. Kept on the interface so existing callers stay valid.
   */
  scaleX: number;
}

/** Bounds for the last-resort horizontal fit, used only if the word ink alone overflows. */
export const MUSHAF_SCALE_MIN = 0.7;
export const MUSHAF_SCALE_MAX = 1;

/**
 * Fraction of the column the WIDEST line fills before justification. We size from the widest
 * line, never the median: a median fit lets any line wider than the median overflow the clipped
 * column, which is how the first and last words of long ayat were lost. A hairline of slack keeps
 * rounding from pushing the widest line past the edge. The 6% headroom also absorbs the small
 * difference between the baked PIL/raqm advances and iOS CoreText / Android HarfBuzz, so a line
 * can never be wider on the device than the table predicted (which clipped edge words).
 */
const MUSHAF_COLUMN_FILL = 0.94;

/**
 * Sanity bound on the word gap, as a fraction of the font size. A *sparse* line (few, short
 * words) needs a wider gap than a dense one to reach the same right margin; the printed Mushaf
 * justifies every line, so the gap is allowed to grow to this bound to fill the column. Only a
 * line sparser than this is treated as a short line the printer set centred.
 */
export const MUSHAF_MAX_GAP_RATIO = 4;
/** Lower bound, so a long line's gaps never collapse into touching words. */
export const MUSHAF_MIN_GAP_RATIO = 0.05;

export interface MushafPageFit {
  /** One size for every line on the page. */
  fontSize: number;
  /** Height of one grid line. */
  lineBox: number;
  /** Height of one surah panel's slot, banner and basmala together. */
  headerBox: number;
  /** Extra room between lines, to fill the block when the page is short. */
  leading: number;
  /** Width of the page's widest line at `fontSize`. */
  widest: number;
  /** Height the lines take once set with `leading`. */
  blockHeight: number;
  lines: MushafLineFit[];
}

/** Width one line takes at `fontSize`, before justification. */
export function lineWidthAt(
  widths: readonly number[],
  fontSize: number,
  gapRatio = MUSHAF_WORD_GAP_RATIO,
): number {
  const words = widths.reduce((sum, width) => sum + width, 0) * (fontSize / MUSHAF_MEASURE_SIZE);
  const gaps = Math.max(0, widths.length - 1) * fontSize * gapRatio;
  return words + gaps;
}

/**
 * Sets one line to the measure. As on quran.com, every line is justified to the column with a
 * tight, even word gap (the natural gap is close to the target, so justification spreads only a
 * small remainder). Only the lines the printer set short (a surah opening/closing) are centred.
 */
export function justifyMushafLine(
  naturalWidth: number,
  availableWidth: number,
  words: number,
  fontSize: number,
  naturalGapRatio = MUSHAF_WORD_GAP_RATIO,
  printedCenter = false,
): { gap: number; align: 'justify' | 'center'; slack: number } {
  const naturalGap = fontSize * naturalGapRatio;
  const slack = availableWidth - naturalWidth;
  const minGap = fontSize * MUSHAF_MIN_GAP_RATIO;
  const maxGap = fontSize * MUSHAF_MAX_GAP_RATIO;
  if (printedCenter || words < 2) {
    // A short line the printer set centred still has to fit the column. On the opening pages
    // (page 2 in particular) its natural gap is wider than the page can afford, so tighten
    // toward the minimum gap before giving up — the same recovery a justified line gets.
    const gaps = Math.max(1, words - 1);
    const gap = slack < 0 ? Math.max(minGap, naturalGap + slack / gaps) : naturalGap;
    return { gap, align: 'center', slack };
  }
  // Every printed line is flush with BOTH margins. Word spaces soak up whatever spare width the
  // line has — glyphs keep their natural shape, only the gaps breathe. Capping the gap here is
  // what left the empty tails the user reported, so the gap now takes exactly the value that
  // fills the column (bounded only by the sanity limit for pathologically sparse lines).
  const gaps = words - 1;
  const fillGap = naturalGap + slack / gaps;
  const gap = Math.min(maxGap, Math.max(minGap, fillGap));
  // Every printed line is justified. The renderer uses `space-between`, so the real on-device
  // word advances decide the gaps; this model value is the prediction used by the page audit.
  // Centring is reserved for the lines the printer actually set short (a surah opening).
  return { gap, align: 'justify', slack };
}

/** Sum of word advances, with no word spaces. */
export function lineInkWidth(widths: readonly number[], fontSize: number): number {
  return widths.reduce((sum, width) => sum + width, 0) * (fontSize / MUSHAF_MEASURE_SIZE);
}

/**
 * Fits a whole page: the largest font at which the widest line still fits the column and the
 * 15-line grid still fits the block, then the exact word gap for every line.
 */
export function fitMushafPageBox(input: MushafFitInput): MushafPageFit {
  const {
    lines,
    headers = 0,
    availableWidth,
    availableHeight,
    gridLines = MUSHAF_GRID_LINES,
    lineRatio,
    minFontSize = 12,
    maxFontSize = 40,
  } = input;
  const width = Math.max(1, availableWidth);
  // Size from the WIDEST line: its word ink PLUS the smallest gap we will ever allow. Then no
  // line — however long — can overflow the clipped column, so no edge word is ever lost. The old
  // median-based fit let long ayat overflow; that was the source of the "missing words".
  const lineUnits = lines.map((line) => {
    const ink = line.widths.reduce((sum, w) => sum + w, 0) / MUSHAF_MEASURE_SIZE;
    const minGaps = Math.max(0, line.widths.length - 1) * MUSHAF_MIN_GAP_RATIO;
    return { ink, units: ink + minGaps };
  });
  const widestUnits = Math.max(0, ...lineUnits.map((line) => line.units));
  const widestInk = Math.max(0, ...lineUnits.map((line) => line.ink));
  const byWidth = widestUnits > 0 ? (width * MUSHAF_COLUMN_FILL) / widestUnits : maxFontSize;
  // The grid holds the lines and the surah panels above them. `lineRatio` already includes the
  // space between lines; MUSHAF_LEADING_RATIO is only the *extra* breathing a short page gets.
  // Counting it here as well shrank every full page's font and helped leave gaps in its lines.
  const totalLines = lines.length + Math.max(0, headers) * MUSHAF_HEADER_UNITS;
  const gridUnits = totalLines * lineRatio;
  const byHeight = availableHeight && availableHeight > 0
    ? availableHeight / Math.max(1, gridUnits)
    : maxFontSize;
  // A hard `minFontSize` floor clipped long ayat on the densest pages (552, 579) even after the
  // widest-line fix. `minFontSize` is now accepted for API compatibility but never overrides the
  // fit: the page's widest line and height budget are the only authorities. The width guard above
  // (width >= 1) is the only protection a degenerate container needs.
  void minFontSize;
  const fontSize = Math.min(byWidth, byHeight, maxFontSize);
  const lineBox = fontSize * lineRatio;
  const widest = widestInk * fontSize;
  const lineFits = lines.map((line) => {
    const naturalWidth = lineWidthAt(line.widths, fontSize);
    const fit = justifyMushafLine(
      naturalWidth,
      width,
      line.widths.length,
      fontSize,
      MUSHAF_WORD_GAP_RATIO,
      line.centered === true,
    );
    // The word gap carries the justification; glyphs are never stretched. `scaleX` is kept for
    // API compatibility but is 1 for every line — see MUSHAF_MAX_GAP_RATIO's cap.
    return { key: line.key, naturalWidth, ...fit, scaleX: 1 };
  });
  const leading = leadingFor(totalLines, gridLines, lineBox, availableHeight);
  return {
    fontSize,
    lineBox,
    headerBox: MUSHAF_HEADER_UNITS * lineBox,
    leading,
    widest,
    blockHeight: totalLines * lineBox + Math.max(0, totalLines - 1) * leading,
    lines: lineFits,
  };
}

/**
 * Spare height on a page is shared between its lines, so a page of 13 lines sits on the same
 * block as a page of 15. It is capped: past that the block is centred rather than opened up.
 */
export function leadingFor(
  lineCount: number,
  gridLines: number,
  lineBox: number,
  availableHeight?: number,
): number {
  const base = lineBox * MUSHAF_LEADING_RATIO;
  // A full grid is already tight: its `lineRatio` fills the block, and adding inter-line leading
  // on top would push lines past the bottom margin. Only short pages get the extra breathing.
  if (lineCount >= gridLines) return 0;
  if (!availableHeight || availableHeight <= 0 || lineCount < 1) return base;
  const gaps = Math.max(1, lineCount - 1);
  const spare = availableHeight - lineCount * lineBox - (lineCount - 1) * base;
  if (spare <= 0) return base;
  return base + Math.min(spare / gaps, lineBox * MAX_LEADING_RATIO);
}

/**
 * QCF V2 (King Fahd Complex page-font) layout fit.
 *
 * Unlike single-font Unicode rendering, every QCF V2 page font (`p1.ttf`..`p604.ttf`) encodes
 * master calligrapher Uthman Taha's exact printed kashidas and word ligatures so that every full
 * printed line naturally spans ~15.5–16.0em (and ~12.0em on opening pages 1–2). No per-word width
 * lookup or artificial gap stretching is needed: one O(1) formula sizes the whole page cleanly.
 */
export const QCF_REGULAR_LINE_EM = 16.05;
export const QCF_OPENING_LINE_EM = 12.4;
export const QCF_LINE_RATIO = 1.68;
export const QCF_HEADER_UNITS = 2.65;

export interface QcfFitInput {
  pageNumber: number;
  lines: readonly { key: string; words: number; centered?: boolean }[];
  headers?: number;
  availableWidth: number;
  availableHeight?: number;
  gridLines?: number;
  maxFontSize?: number;
}

export function fitQcfPageBox(input: QcfFitInput): MushafPageFit {
  const {
    pageNumber,
    lines,
    headers = 0,
    availableWidth,
    availableHeight,
    gridLines = MUSHAF_GRID_LINES,
    maxFontSize = 36,
  } = input;
  const width = Math.max(1, availableWidth);
  const isOpening = pageNumber === 1 || pageNumber === 2;
  const lineEm = isOpening ? QCF_OPENING_LINE_EM : QCF_REGULAR_LINE_EM;
  // 98% fill leaves a subtle 2% safety margin against sub-pixel rounding on iOS/Android.
  const byWidth = (width * 0.98) / lineEm;
  const totalLines = lines.length + Math.max(0, headers) * QCF_HEADER_UNITS;
  const byHeight = availableHeight && availableHeight > 0
    ? availableHeight / Math.max(1, totalLines * QCF_LINE_RATIO)
    : maxFontSize;
  const fontSize = Math.min(byWidth, byHeight, maxFontSize);
  const lineBox = fontSize * QCF_LINE_RATIO;
  const headerBox = QCF_HEADER_UNITS * lineBox;
  const widest = lineEm * fontSize;
  const lineFits: MushafLineFit[] = lines.map((line) => ({
    key: line.key,
    gap: 0,
    align: line.centered || line.words < 2 ? 'center' : 'justify',
    naturalWidth: widest,
    slack: Math.max(0, width - widest),
    scaleX: 1,
  }));
  const leading = leadingFor(totalLines, gridLines, lineBox, availableHeight);
  return {
    fontSize,
    lineBox,
    headerBox,
    leading,
    widest,
    blockHeight: totalLines * lineBox + Math.max(0, totalLines - 1) * leading,
    lines: lineFits,
  };
}
