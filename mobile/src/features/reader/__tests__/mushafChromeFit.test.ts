import {
  MUSHAF_CHROME,
  MUSHAF_CHROME_MAX_FONT_SCALE,
  MUSHAF_TOOLBAR,
  mushafChromeHeight,
  mushafToolbarLayout,
  mushafToolbarWidth,
} from '../mushafLayout';

describe('Mushaf page chrome', () => {
  it('reserves exactly the header + footer boxes the page renders', () => {
    expect(mushafChromeHeight(false)).toBe(84);
    expect(mushafChromeHeight(true)).toBe(54);
    expect(MUSHAF_CHROME.normal.header + MUSHAF_CHROME.normal.headerGap + MUSHAF_CHROME.normal.footer).toBe(84);
  });

  it('keeps footer content inside its fixed box at the capped text scale', () => {
    // Mirrors MushafLines styles: padding top + one line box at the capped text scale.
    const normal = 8 + 16 * MUSHAF_CHROME_MAX_FONT_SCALE;
    const compact = 4 + 14 * MUSHAF_CHROME_MAX_FONT_SCALE;
    expect(normal).toBeLessThanOrEqual(MUSHAF_CHROME.normal.footer);
    expect(compact).toBeLessThanOrEqual(MUSHAF_CHROME.compact.footer);
  });

  it('pays for the page frame out of the old header strip, leaving the lines their height', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { MUSHAF_FRAME } = require('../MushafPager');
    // Frame: 2 + 2 + 1 + 4 above the lines, 2 + 1 + 2 + 2 below; compact 2 + 1 + 1 twice.
    expect(MUSHAF_FRAME.normal.vertical).toBe(2 + 2 + 1 + 4 + 2 + 1 + 2 + 2);
    expect(MUSHAF_FRAME.compact.vertical).toBe(2 * (2 + 1 + 1));
    expect(MUSHAF_FRAME.normal.side).toBe(2 + 2 + 1);
    expect(MUSHAF_FRAME.compact.side).toBe(2 + 1 + 1);
    for (const size of ['normal', 'compact'] as const) {
      const head = MUSHAF_CHROME[size].header + MUSHAF_CHROME[size].headerGap - MUSHAF_FRAME[size].vertical;
      // What is left is the running head: room for one line of the surah's name.
      expect(head).toBeGreaterThanOrEqual(size === 'normal' ? 20 : 17);
    }
  });
});

describe('Mushaf toolbar fit', () => {
  const widths = [320, 360, 375, 390, 393, 412, 430, 480, 600, 820, 1024];
  it.each(widths)('never exceeds the screen at %ipx', (w) => {
    const layout = mushafToolbarLayout(w);
    const room = w - 2 * MUSHAF_TOOLBAR.sidePad;
    if (layout === 'stacked') {
      // Each stacked row is the wider of the dots row and the tools+study row.
      const t = MUSHAF_TOOLBAR.compact;
      const tools = 5 * t.tool + t.studyChip + MUSHAF_TOOLBAR.divider + 6 * t.gap + 2 * t.padX;
      expect(tools).toBeLessThanOrEqual(room);
    } else {
      expect(mushafToolbarWidth(layout)).toBeLessThanOrEqual(room);
    }
  });

  it('uses the roomy row on tablets and the tight row on common phones', () => {
    expect(mushafToolbarLayout(820)).toBe('single');
    expect(mushafToolbarLayout(393)).toBe('compact');
    expect(mushafToolbarLayout(375)).toBe('compact');
    expect(mushafToolbarLayout(320)).toBe('stacked');
  });
});

describe('Mushaf word ink padding', () => {
  it('gives each word box a few points of ink room on both sides', () => {
    const { mushafInkPad, MUSHAF_INK_PAD_EM } = require('../mushafLayout');
    const pad = mushafInkPad(30);
    expect(pad).toBeCloseTo(30 * MUSHAF_INK_PAD_EM, 1);
    expect(pad).toBeGreaterThan(3);
  });
});
