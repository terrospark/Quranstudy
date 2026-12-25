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
 * column, which is how the first and last words of long ayat were lost.
 *
 * The page font follows this fill directly, and every looser line turns its surplus into word gap,
 * so it is also what scatters lines. Measured over all 604 pages at a 353pt column:
 *   0.94 -> 15.7% of justified lines scattered (gap > 0.55em), 273 pages under 20pt
 *   0.97 ->  9.1%                                           , 182 pages under 20pt
 * The headroom left is the 3% here plus the 0.05em minimum gap on every word break (up to ~3.5%
 * more on a 15-word line), so ink can run ~6% wider than the baked table before words touch. The
 * table is also calibrated against native shaping on the device (`calibrateFamily`), which removes
 * the systematic part of that difference; a test pins that a uniform +2% still clips nothing.
 */
export const MUSHAF_COLUMN_FILL = 0.97;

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
  // quran.com's rule (src/components/Verse/pageUtils.ts): every reading-view line is set
  // `space-between` except pages 1–2 and a fixed list of printed short lines. A line is never
  // centred just because it is short in this font. The renderer uses `space-between`, so the real
  // on-device word advances decide the gaps; this model value is the audit's prediction.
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
  const leading = leadingFor(totalLines, gridLines, lineBox, availableHeight, true);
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
  fillFullPage = false,
): number {
  const base = lineBox * MUSHAF_LEADING_RATIO;
  if (lineCount >= gridLines) {
    // A full grid set by the screen's HEIGHT already fills the block: extra leading would push its
    // lines past the bottom margin. But when the WIDEST LINE sets the font (Naskh and Modern
    // spelling on a phone), 15 lines fill only ~60% of the block and the page sat as a band in
    // the middle of the screen. `fillFullPage` spreads such a page over the block instead, as the
    // printed page fills its frame — never past it, and capped like a short page's leading.
    if (!fillFullPage || !availableHeight || availableHeight <= 0 || lineCount < 2) return 0;
    const room = (availableHeight - lineCount * lineBox) / (lineCount - 1);
    return Math.max(0, Math.min(room, lineBox * MAX_LEADING_RATIO));
  }
  if (!availableHeight || availableHeight <= 0 || lineCount < 1) return base;
  const gaps = Math.max(1, lineCount - 1);
  // Never let the leading push the block past `availableHeight`: when the lines alone already
  // fill it (a page with a surah panel on a short screen) the leading shrinks toward zero.
  const room = (availableHeight - lineCount * lineBox) / gaps;
  if (room <= base) return Math.max(0, room);
  const spare = availableHeight - lineCount * lineBox - (lineCount - 1) * base;
  return base + Math.min(spare / gaps, lineBox * MAX_LEADING_RATIO);
}

/**
 * The widest line any page can carry, in ems at the page's own font, including the minimum word
 * spaces — measured over all 604 pages and each script's drawn strings (see
 * `__tests__/mushafColumn.test.ts`, which fails if a page ever exceeds it). Sizing the column from
 * this is what keeps every page on the SAME column on a big or short screen.
 */
export const MUSHAF_WIDEST_LINE_UNITS: Readonly<Record<string, number>> = {
  uthmani: 20.6,
  naskh: 22.5,
  imlaei: 22.6,
  indopak: 22.9,
  /** QCF V2 page fonts: 16.37em widest line plus a little for kerning. */
  qcf: 16.5,
};

/**
 * A typical page's widest line, per script (about the 25th percentile over all 604 pages). The
 * column is sized from THIS, not from the single widest page: sizing from the extreme leaves
 * every ordinary page with a loose line when the screen's height, not its width, sets the font.
 * The few wider pages simply set slightly smaller, exactly as they do on a phone.
 */
export const MUSHAF_TYPICAL_LINE_UNITS: Readonly<Record<string, number>> = {
  uthmani: 15.5,
  naskh: 17.3,
  imlaei: 17.3,
  indopak: 17.3,
};

/**
 * Widest text column the book pager sets. Past this a line of print stops being a comfortable
 * measure and the page font would have to grow beyond what a screen reads well, so the column
 * stays centred at this width instead of stretching every line across a tablet.
 */
export const MUSHAF_MAX_COLUMN = 820;

/** Smallest the reader's "text size" setting shrinks the column to (it never enlarges it). */
export const MUSHAF_MIN_TEXT_SCALE = 0.75;

/**
 * Width of the one text column every page of the reader is set on. It is the room the screen
 * gives, but never wider than `MUSHAF_MAX_COLUMN`, and never wider than the page font the SCREEN'S
 * HEIGHT allows can fill: a 15-line page on a short landscape phone is set small, and spreading
 * those lines across 800pt would turn every word gap into a gutter. The text-size setting below
 * 100% narrows the column in the same proportion, so the page gets smaller instead of looser.
 */
export function mushafColumnWidth(input: {
  available: number;
  blockHeight: number;
  lineRatio: number;
  maxFontSize: number;
  widestUnits: number;
  textScale?: number;
  fill?: number;
  /** Lines on a full page of the printed Mushaf (15 Madani, 16 IndoPak). */
  gridLines?: number;
}): number {
  const { available, blockHeight, lineRatio, maxFontSize, widestUnits, textScale = 1, fill = MUSHAF_COLUMN_FILL, gridLines = MUSHAF_GRID_LINES } = input;
  if (!(available > 0)) return 0;
  const heightFont = blockHeight > 0 ? blockHeight / (gridLines * lineRatio) : maxFontSize;
  const fontCap = Math.max(1, Math.min(heightFont, maxFontSize));
  const forFont = (fontCap * widestUnits) / fill;
  const scale = textScale >= 1 ? 1 : Math.max(MUSHAF_MIN_TEXT_SCALE, textScale);
  return Math.max(1, Math.min(available, MUSHAF_MAX_COLUMN, forFont) * scale);
}

/** Largest page font any screen sets. A 15-line page this large still fits a 12.9" tablet's height. */
export const MUSHAF_MAX_FONT = 56;

/** Side padding of a page on a phone, in points; it tightens a little as the reader's text grows. */
export function mushafSidePad(userScale: number): number {
  return userScale > 1 ? Math.max(4, Math.round(18 - (userScale - 1) * 30)) : 18;
}

/**
 * The font ceiling for a page set on `containerWidth`. A phone-width column never grows past the
 * reader's own size; a tablet column may, up to what its width can carry.
 */
export function mushafFallbackMaxFont(containerWidth: number, baseFont: number): number {
  return containerWidth > 440
    ? Math.max(baseFont, Math.min(MUSHAF_MAX_FONT, containerWidth / 15))
    : baseFont;
}

/**
 * The one text column every page of a screen is set on, and the side padding that centres it.
 * Pager and audit both call this, so what the audit proves is what the reader draws.
 */
export function mushafPageColumn(input: {
  pageWidth: number;
  horizontalInset: number;
  blockHeight: number;
  lineRatio: number;
  script: string;
  userScale: number;
  gridLines?: number;
}): { containerWidth: number; horizontalPad: number } {
  const { pageWidth, horizontalInset, blockHeight, lineRatio, script, userScale, gridLines } = input;
  const pad = mushafSidePad(userScale);
  const available = Math.max(0, pageWidth - 2 * pad - 2 * horizontalInset);
  const containerWidth = Math.floor(mushafColumnWidth({
    available,
    blockHeight,
    lineRatio,
    maxFontSize: MUSHAF_MAX_FONT,
    widestUnits: MUSHAF_TYPICAL_LINE_UNITS[script] ?? MUSHAF_TYPICAL_LINE_UNITS.uthmani,
    textScale: userScale,
    gridLines,
  }));
  return { containerWidth, horizontalPad: pad + (available - containerWidth) / 2 };
}

/** A phone held sideways: too short to show a printed page whole, so the page scrolls instead. */
export const MUSHAF_SIDEWAYS_MAX_HEIGHT = 500;
export function isSidewaysPhone(width: number, height: number): boolean {
  return width > height && height < MUSHAF_SIDEWAYS_MAX_HEIGHT;
}

/** Largest page font on a phone held sideways: the size the page fonts are drawn at upright. */
export const MUSHAF_SIDEWAYS_FONT = 36;
/** Room inside the frame above the first line and below the last, for the marks that stand past them. */
export const MUSHAF_SIDEWAYS_INK_ROOM = 16;
/** Room the reader's side rail takes, and the window width it appears from (see ReaderShell). */
export const MUSHAF_RAIL = { from: 900, width: 96 } as const;

/**
 * The text column on a phone held sideways. The WIDTH sets the page font, up to
 * `MUSHAF_SIDEWAYS_FONT`, and the column is no wider than that font fills, so words do not drift
 * apart; the height plays no part, because the page scrolls.
 */
export function mushafSidewaysColumn(input: {
  pageWidth: number;
  horizontalInset: number;
  script: string;
  userScale: number;
}): { containerWidth: number; horizontalPad: number } {
  const { pageWidth, horizontalInset, script, userScale } = input;
  const inside = Math.max(0, pageWidth - 2 * horizontalInset);
  const rail = pageWidth >= MUSHAF_RAIL.from ? MUSHAF_RAIL.width : 0;
  const available = Math.max(0, inside - 2 * mushafSidePad(userScale) - rail);
  const units = MUSHAF_TYPICAL_LINE_UNITS[script] ?? MUSHAF_TYPICAL_LINE_UNITS.uthmani!;
  const forText = (MUSHAF_SIDEWAYS_FONT * units) / MUSHAF_COLUMN_FILL;
  // Uthmani pages are drawn in the page fonts, or in the bundled face with tajweed colours: one
  // column has to carry both.
  const forFont = script === 'uthmani' ? Math.max(forText, (MUSHAF_SIDEWAYS_FONT * QCF_REGULAR_LINE_EM) / 0.98) : forText;
  const scale = Math.max(MUSHAF_MIN_TEXT_SCALE, Math.min(1, userScale));
  const containerWidth = Math.floor(Math.min(available, Math.ceil(forFont)) * scale);
  return { containerWidth, horizontalPad: (inside - containerWidth) / 2 };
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
/**
 * The only three pages whose widest line is wider than the shared 16.05em measure. Measured by
 * summing every word's glyph advance in that page's own font (8,791 lines, all 604 pages): every
 * other regular line is 13.97–16.07em (99% between 15.2 and 15.8em). Rounded up to the next 0.01em.
 * Without this, p72 L10 and p254 L7 would sit at ~99.9% of the column, leaving no margin for the
 * kerning the measurement did not model.
 */
export const QCF_WIDE_PAGE_EM: Readonly<Record<number, number>> = {
  72: 16.36,
  254: 16.37,
  575: 16.07,
};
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
  const lineEm = isOpening ? QCF_OPENING_LINE_EM : QCF_WIDE_PAGE_EM[pageNumber] ?? QCF_REGULAR_LINE_EM;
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

/**
 * Fixed heights of the page's own chrome: the Juz'/surah strip above the lines and the footer
 * strip below them. The text block is sized from their sum, so they are FIXED boxes (the text in
 * them has its font scaling capped), never content-sized: a larger system text size must not
 * grow them and squeeze the lines out of the room the layout gave them.
 */
/** How far the printed page's bottom edge, and the dock's, sit above the bottom safe area. */
export const PAGE_BOTTOM_GAP = 4;
export const DOCK_BOTTOM_GAP = 8;
/** How tall the open dock is drawn on a printed page: a 60pt row, 6pt padding and the glass edge. */
export const DOCK_BAR_HEIGHT = 74;
/** Clear space between the dock and what must stay readable above it. */
const DOCK_CLEARANCE = 4;

/** On a wide iPad held sideways the Mushaf's controls stand in a rail at the side, not a dock. */
export function readerHasRail(width: number, height: number): boolean {
  return width >= 900 && width > height;
}

/**
 * How far an upright printed page's bottom edge sits above the bottom safe area, so the open dock
 * never covers a line of Quran. The page keeps this size whether the dock is open or folded.
 * Only the footer strip (page number, juz) goes behind the dock, unless it carries "Mark this page
 * read" (`footerClear`): then the whole page stands above the dock.
 */
export function uprightPageBottom({ rail, footerClear }: { rail: boolean; footerClear: boolean }): number {
  if (rail) return PAGE_BOTTOM_GAP;
  const dockTop = DOCK_BOTTOM_GAP + DOCK_BAR_HEIGHT + DOCK_CLEARANCE;
  return footerClear ? dockTop : dockTop - MUSHAF_CHROME.normal.footer;
}

export const MUSHAF_CHROME = {
  normal: { header: 36, headerGap: 12, footer: 36 },
  compact: { header: 24, headerGap: 6, footer: 24 },
} as const;

/**
 * What the page frame costs. `side` is each side's two lines and the gap between them; `vertical`
 * is top plus bottom, lines and padding together. The frame is paid for out of the old header
 * strip's room (`MUSHAF_CHROME` header + headerGap), so the height left for the lines is unchanged.
 */
export const MUSHAF_FRAME = {
  normal: { side: 5, vertical: 16 },
  compact: { side: 4, vertical: 8 },
} as const;

/** Largest system text-size multiplier the page strips honour; they must still fit their box. */
export const MUSHAF_CHROME_MAX_FONT_SCALE = 1.15;

export function mushafChromeHeight(compact: boolean): number {
  const c = compact ? MUSHAF_CHROME.compact : MUSHAF_CHROME.normal;
  return c.header + c.headerGap + c.footer;
}

/**
 * The floating Mushaf toolbar's marker/tool row: 5 colour dots, 5 tools and the Study chip.
 * `single` is the roomy one-capsule row, `compact` the same row with tighter controls, and
 * `stacked` splits it in two rows so nothing is pushed past the screen edge on the narrowest
 * phones. Widths mirror the styles in MushafOverlay.tsx.
 */
export type MushafToolbarLayout = 'single' | 'compact' | 'stacked';

export const MUSHAF_TOOLBAR = {
  single: { dot: 25, tool: 30, studyChip: 52, gap: 5, padX: 11 },
  compact: { dot: 20, tool: 25, studyChip: 46, gap: 3, padX: 7 },
  divider: 5,
  sidePad: 18,
} as const;

export function mushafToolbarWidth(layout: 'single' | 'compact'): number {
  const t = MUSHAF_TOOLBAR[layout];
  // 5 dots + 5 tools + study chip, 2 dividers, the gaps between all 13 children, side padding.
  return 5 * t.dot + 5 * t.tool + t.studyChip + 2 * MUSHAF_TOOLBAR.divider + 12 * t.gap + 2 * t.padX;
}

export function mushafToolbarLayout(screenWidth: number): MushafToolbarLayout {
  const room = screenWidth - 2 * MUSHAF_TOOLBAR.sidePad;
  if (room >= mushafToolbarWidth('single')) return 'single';
  if (room >= mushafToolbarWidth('compact')) return 'compact';
  return 'stacked';
}

/**
 * Arabic glyph ink can overhang its advance width (long final strokes, QCF sidebearings). Native
 * text views clip anything outside their own frame, which cut the last letter of words such as
 * ٱلْبَصَر. Each word's Text gets this much padding on both sides and the same negative margin, so
 * the drawn box is larger while the layout slot (and so every measured width) is unchanged.
 */
export const MUSHAF_INK_PAD_EM = 0.4;

/**
 * `extraEm` widens the pad for the few QCF words whose ink reaches past 0.4em (see
 * `qcfInkOverhang.ts`); the result is never below the default.
 */
export function mushafInkPad(fontSize: number, extraEm = 0): number {
  return Math.round(fontSize * Math.max(MUSHAF_INK_PAD_EM, extraEm) * 100) / 100;
}

/**
 * Marks and long strokes also reach past a line's box vertically: the line box is only 1.35–1.72em
 * tall, while stacked Arabic marks stand 1.2–2.9em above the baseline. Per face, how far (in ems)
 * the tallest/lowest ink of any string it draws reaches beyond the box, under both ways iOS places
 * the baseline in a short line box (centred, or with the descent kept at the bottom), plus 0.03em.
 * Measured over every drawn string; padding the Text by this much (and pulling it back with an
 * equal negative margin) keeps the layout unchanged and gives the ink its room.
 */
export const MUSHAF_INK_PAD_Y_EM: Readonly<Record<string, { top: number; bottom: number }>> = {
  qcf: { top: 0.9, bottom: 0.45 },
  UthmanicHafs: { top: 0.49, bottom: 0.28 },
  ScheherazadeNew: { top: 1.09, bottom: 0.83 },
  NotoNastaliqUrdu: { top: 1.84, bottom: 0.62 },
};

/** Vertical ink padding for a word drawn in `face` (a font family, or 'qcf' for the page fonts). */
export function mushafInkPadY(fontSize: number, face: string): { top: number; bottom: number } {
  const em = MUSHAF_INK_PAD_Y_EM[face] ?? MUSHAF_INK_PAD_Y_EM.NotoNastaliqUrdu!;
  return { top: Math.round(fontSize * em.top * 100) / 100, bottom: Math.round(fontSize * em.bottom * 100) / 100 };
}
