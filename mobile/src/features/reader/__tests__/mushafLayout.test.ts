import {
  MUSHAF_GRID_LINES,
  MUSHAF_HEADER_UNITS,
  MUSHAF_LEADING_RATIO,
  MUSHAF_MEASURE_SIZE,
  MUSHAF_COLUMN_FILL,
  MUSHAF_MAX_GAP_RATIO,
  MUSHAF_WORD_GAP_RATIO,
  fitMushafPageBox,
  justifyMushafLine,
  leadingFor,
  lineInkWidth,
  lineWidthAt,
} from '../mushafLayout';

/** Widths of a line whose words are all `width` at the measure size. */
const line = (key: string, words: number, width: number) => ({
  key,
  widths: Array.from({ length: words }, () => width),
});

describe('lineWidthAt', () => {
  it('scales word widths with the font size and adds the word gaps', () => {
    // A word 500 wide at the measure size is 5 font sizes wide: 100pt at fontSize 20.
    expect(lineWidthAt([500, 500], 20)).toBeCloseTo(200 + 20 * MUSHAF_WORD_GAP_RATIO);
    expect(lineWidthAt([500, 500], 40)).toBeCloseTo(400 + 40 * MUSHAF_WORD_GAP_RATIO);
  });

  it('counts no gap for a single word', () => {
    expect(lineWidthAt([500], 10)).toBeCloseTo(50);
    expect(lineWidthAt([], 10)).toBe(0);
  });
});

describe('justifyMushafLine', () => {
  it('justifies a line when the leftover width is small enough to read as set type', () => {
    const fit = justifyMushafLine(320, 335, 10, 20);
    expect(fit.align).toBe('justify');
    expect(fit.slack).toBeCloseTo(15);
    // The spare 15pt is spread over the 9 word gaps on top of their natural width.
    expect(fit.gap).toBeCloseTo(20 * MUSHAF_WORD_GAP_RATIO + 15 / 9);
  });

  it('justifies every multi-word line that can reach both margins without scattering', () => {
    expect(justifyMushafLine(320, 335, 10, 20).align).toBe('justify');
    expect(justifyMushafLine(295, 335, 4, 20).align).toBe('justify');
    expect(justifyMushafLine(240, 335, 8, 20).align).toBe('justify');
  });

  it('justifies a short line rather than centring it, as quran.com does', () => {
    // 4 words over 215pt of slack: quran.com still sets it space-between, never centred by width.
    const fit = justifyMushafLine(120, 335, 4, 20);
    expect(fit.align).toBe('justify');
    expect(fit.gap).toBeCloseTo(20 * MUSHAF_WORD_GAP_RATIO + 215 / 3);
  });

  it('centres only what the print itself sets centred', () => {
    expect(justifyMushafLine(120, 335, 4, 20, 0.12, true).align).toBe('center');
  });

  it('centres a single word whatever the measure', () => {
    expect(justifyMushafLine(120, 335, 1, 20).align).toBe('center');
  });

  it('tightens gaps rather than clipping when a line overruns the column', () => {
    const fit = justifyMushafLine(360, 335, 8, 20);
    expect(fit.align).toBe('justify');
    // The overrun is absorbed by tightening the gaps down to the minimum, never by clipping.
    expect(fit.gap).toBeCloseTo(20 * 0.05);
  });

  it('never sets a word gap past the sanity bound, justified or centred', () => {
    const fontSize = 20;
    for (const natural of [60, 120, 200, 300]) {
      const fit = justifyMushafLine(natural, 335, 4, fontSize);
      expect(fit.gap).toBeLessThanOrEqual(fontSize * MUSHAF_MAX_GAP_RATIO + 0.001);
      expect(fit.gap).toBeGreaterThanOrEqual(fontSize * MUSHAF_WORD_GAP_RATIO - 0.001);
    }
  });

});

describe('fitMushafPageBox', () => {
  const page = [
    line('3:1', 9, 165),
    line('3:2', 10, 148),
    line('3:3', 8, 160),
  ];

  it('sets one size for the page, fixed by its widest line', () => {
    const fit = fitMushafPageBox({ lines: page, availableWidth: 335, lineRatio: 1.65, maxFontSize: 40 });
    expect(fit.fontSize).toBeLessThan(24);
    // The widest line lands short of the measure, leaving headroom for native shaping.
    expect(fit.widest).toBeLessThanOrEqual(335 * MUSHAF_COLUMN_FILL + 0.0001);
    expect(fit.widest).toBeGreaterThan(300);
    expect(new Set(fit.lines.map(() => fit.fontSize)).size).toBe(1);
  });

  it('never sets a page larger than the reader’s size', () => {
    const short = [line('1:1', 4, 200)];
    const fit = fitMushafPageBox({ lines: short, availableWidth: 335, lineRatio: 1.65, maxFontSize: 22 });
    expect(fit.fontSize).toBe(22);
  });

  it('caps the size when the 15-line grid does not fit the block', () => {
    const lines = Array.from({ length: MUSHAF_GRID_LINES }, (_, index) => line(`3:${index}`, 9, 130));
    const fit = fitMushafPageBox({
      lines,
      availableWidth: 335,
      availableHeight: 400,
      lineRatio: 1.65,
      maxFontSize: 40,
    });
    // 15 lines of 1.65× the font size must fit 400pt. Extra leading is only for short pages.
    const grid = MUSHAF_GRID_LINES * 1.65;
    expect(fit.fontSize).toBeCloseTo(400 / grid, 5);
    expect(fit.blockHeight).toBeLessThanOrEqual(400.5);
  });

  it('spreads a full page whose width sets the font over the whole block, not a band in the middle', () => {
    // Naskh / Modern spelling: the widest line caps the font well below what the height allows,
    // so 15 tight lines filled ~62% of the screen and sat centred between two empty bands.
    const lines = Array.from({ length: MUSHAF_GRID_LINES }, (_, index) => line(`3:${index}`, 9, 200));
    const fit = fitMushafPageBox({ lines, availableWidth: 339, availableHeight: 655, lineRatio: 1.48, maxFontSize: 27 });
    expect(fit.fontSize * 1.48 * MUSHAF_GRID_LINES).toBeLessThan(655 * 0.8);
    expect(fit.leading).toBeGreaterThan(0);
    expect(fit.blockHeight).toBeGreaterThan(655 * 0.9);
    expect(fit.blockHeight).toBeLessThanOrEqual(655.5);
  });

  it('lets an overlong line shrink below the soft floor instead of overflowing', () => {
    // A hard minimum used to force 12pt here, which clipped the line in the 60pt column. The
    // minimum is now a preference: the widest line decides the size so no word is ever lost.
    const fit = fitMushafPageBox({
      lines: [line('3:1', 12, 4000)],
      availableWidth: 60,
      lineRatio: 1.65,
      minFontSize: 12,
      maxFontSize: 24,
    });
    expect(fit.fontSize).toBeLessThan(12);
    const ink = lineInkWidth([4000], fit.fontSize);
    expect(ink + 11 * fit.lines[0].gap).toBeLessThanOrEqual(60.5);
  });

  it('justifies every line, sparse or full, and centres only printed-centre lines', () => {
    const fit = fitMushafPageBox({
      lines: [line('3:1', 10, 150), line('3:2', 3, 300), { ...line('3:3', 3, 300), centered: true }],
      availableWidth: 335,
      lineRatio: 1.65,
      maxFontSize: 40,
    });
    expect(fit.lines.map((l) => l.align)).toEqual(['justify', 'justify', 'center']);
  });

  it('never distorts glyphs: every line keeps scaleX at 1', () => {
    const width = 335;
    const fit = fitMushafPageBox({
      lines: [line('3:1', 10, 180), line('3:2', 10, 220)],
      availableWidth: width,
      lineRatio: 1.65,
      maxFontSize: 40,
    });
    for (const fitLine of fit.lines) {
      expect(fitLine.align).toBe('justify');
      expect(fitLine.scaleX).toBe(1);
      // The gap, not a horizontal scale, carries the fit.
      expect(fitLine.gap).toBeGreaterThan(0);
    }
    // The shorter line opens its gaps further to reach the column.
    expect(fit.lines[0]!.gap).toBeGreaterThan(fit.lines[1]!.gap);
  });

  it('never overflows the column — no edge word is clipped on a page with a long line', () => {
    // Regression: a page of normal lines plus one much longer ayah. The old median-based fit
    // sized the font too large, so the long line overflowed the clipped column and lost words.
    const width = 335;
    const lines = [
      ...Array.from({ length: 14 }, (_, i) => line(`3:${i}`, 9, 180)),
      line('3:14', 9, 240), // the long ayah
    ];
    const fit = fitMushafPageBox({ lines, availableWidth: width, lineRatio: 1.65, maxFontSize: 40 });
    for (const input of lines) {
      const fitted = fit.lines.find((l) => l.key === input.key)!;
      const ink = lineInkWidth(input.widths, fit.fontSize);
      const finalWidth = ink + (input.widths.length - 1) * fitted.gap;
      expect(finalWidth).toBeLessThanOrEqual(width + 0.5);
    }
  });

  it('leaves centred lines at their natural width', () => {
    const fit = fitMushafPageBox({
      lines: [{ key: '3:1', widths: Array.from({ length: 3 }, () => 300), centered: true }],
      availableWidth: 335,
      lineRatio: 1.65,
      maxFontSize: 40,
    });
    expect(fit.lines[0]?.align).toBe('center');
    expect(fit.lines[0]?.scaleX).toBe(1);
  });

  it('gives a surah panel its share of the grid, so the lines still fit the block', () => {
    const withoutPanel = fitMushafPageBox({ lines: [line('3:1', 10, 300)], availableWidth: 335, availableHeight: 596, lineRatio: 1.65, maxFontSize: 40 });
    const withPanel = fitMushafPageBox({ lines: [line('3:1', 10, 300)], headers: 1, availableWidth: 335, availableHeight: 596, lineRatio: 1.65, maxFontSize: 40 });
    expect(withPanel.fontSize).toBeLessThanOrEqual(withoutPanel.fontSize);
    expect(withPanel.headerBox).toBeCloseTo(MUSHAF_HEADER_UNITS * withPanel.lineBox);
    expect(withPanel.blockHeight).toBeLessThanOrEqual(596.5);
  });
});

describe('leadingFor', () => {
  it('gives a short page a larger leading so it sits on the same block', () => {
    const full = leadingFor(15, MUSHAF_GRID_LINES, 33, 520);
    const short = leadingFor(13, MUSHAF_GRID_LINES, 33, 520);
    expect(short).toBeGreaterThan(full);
    expect(13 * 33 + 12 * short).toBeCloseTo(520, 0);
  });

  it('stops opening the block up past the cap', () => {
    const leading = leadingFor(3, MUSHAF_GRID_LINES, 30, 600);
    expect(leading).toBeLessThanOrEqual(30 * 0.6 + 30 * MUSHAF_LEADING_RATIO);
  });

  it('keeps a full grid tight — no extra leading between its lines', () => {
    expect(leadingFor(15, MUSHAF_GRID_LINES, 33, 15 * 33)).toBe(0);
  });
});

describe('measure size', () => {
  it('is the size the word widths are taken at', () => {
    expect(MUSHAF_MEASURE_SIZE).toBe(100);
    expect(lineWidthAt([MUSHAF_MEASURE_SIZE], MUSHAF_MEASURE_SIZE)).toBe(MUSHAF_MEASURE_SIZE);
  });
});

describe('room for the dock under an upright printed page', () => {
  const { DOCK_BAR_HEIGHT, DOCK_BOTTOM_GAP, MUSHAF_CHROME, PAGE_BOTTOM_GAP, readerHasRail, uprightPageBottom } =
    jest.requireActual<typeof import('../mushafLayout')>('../mushafLayout');
  const dockTop = DOCK_BOTTOM_GAP + DOCK_BAR_HEIGHT;

  it('ends the last line of Quran above the open dock', () => {
    const linesEnd = uprightPageBottom({ rail: false, footerClear: false }) + MUSHAF_CHROME.normal.footer;
    expect(linesEnd).toBeGreaterThan(dockTop);
  });

  it('lifts the footer strip clear too when it carries the mark-read button', () => {
    expect(uprightPageBottom({ rail: false, footerClear: true })).toBeGreaterThan(dockTop);
  });

  it('gives a side rail the whole height', () => {
    expect(readerHasRail(1366, 1024)).toBe(true);
    expect(readerHasRail(1024, 1366)).toBe(false);
    expect(uprightPageBottom({ rail: true, footerClear: true })).toBe(PAGE_BOTTOM_GAP);
  });
});
