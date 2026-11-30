/**
 * Every printed page, in every script, on phones and tablets: no word may clip, every justified
 * line must reach both margins, and the page block must fit the screen. The fixtures hold each
 * page's word advances measured from the exact string the reader DRAWS (ayah medallions in
 * UthmanicHafs, IndoPak words after `nastaliqText`), so this guards the real layout, not a proxy.
 * Column and font ceiling come from the same helpers `MushafPager` and the layout provider use.
 */
import uthmani from './fixtures/mushaf-page-widths.json';
import naskh from './fixtures/mushaf-page-widths-naskh.json';
import imlaei from './fixtures/mushaf-page-widths-imlaei.json';
import indopak from './fixtures/mushaf-page-widths-indopak.json';
import {
  fitMushafPageBox,
  lineInkWidth,
  MUSHAF_MAX_GAP_RATIO,
  MUSHAF_MIN_GAP_RATIO,
  mushafFallbackMaxFont,
  mushafPageColumn,
} from '../mushafLayout';
import { mushafEdition } from '../mushafEditions';
import { mushafFace } from '../script';
import type { Script } from '../readerSettings';

type PageFixture = { lines: number[][]; centered: boolean[]; headers: number };
const DATA: Record<Script, Record<string, PageFixture>> = {
  uthmani: uthmani as never,
  naskh: naskh as never,
  imlaei: imlaei as never,
  indopak: indopak as never,
};
const ARABIC_BASE = 27;
const STEP = 0.025;
const snap = (s: number) => Math.floor(s / STEP + 1e-6) * STEP;

interface Screen { name: string; width: number; height: number; top: number; bottom: number; chrome: number; twoUp?: boolean }
const SCREENS: Screen[] = [
  { name: 'iPhone SE', width: 320, height: 568, top: 28, bottom: 4, chrome: 84 },
  { name: 'iPhone 15 Pro', width: 393, height: 852, top: 67, bottom: 38, chrome: 84 },
  { name: 'Pro Max', width: 430, height: 932, top: 67, bottom: 38, chrome: 84 },
  { name: 'iPad 820', width: 820, height: 1180, top: 32, bottom: 24, chrome: 84 },
  { name: 'iPad Pro 12.9', width: 1024, height: 1366, top: 32, bottom: 24, chrome: 84 },
  { name: 'phone landscape', width: 844, height: 390, top: 8, bottom: 4, chrome: 54 },
  { name: 'iPad two-up', width: 590, height: 820, top: 32, bottom: 24, chrome: 84, twoUp: true },
];

function setUp(screen: Screen, script: Script, userScale: number) {
  const face = mushafFace(script);
  const gridLines = mushafEdition(script).gridLines;
  const blockHeight = screen.height - screen.top - screen.bottom - screen.chrome;
  const { containerWidth } = mushafPageColumn({
    pageWidth: screen.width, horizontalInset: 0, blockHeight, lineRatio: face.lineRatio, script, userScale, gridLines,
  });
  const verticalFit = Math.min(1, blockHeight / (gridLines * ARABIC_BASE * face.sizeFactor * face.lineRatio));
  const baseFont = ARABIC_BASE * snap(userScale * Math.max(verticalFit, 0.55)) * face.sizeFactor;
  return { face, gridLines, blockHeight, containerWidth, baseFont, maxFont: mushafFallbackMaxFont(containerWidth, baseFont) };
}

describe.each(Object.keys(DATA) as Script[])('%s: every page of the Mushaf', (script) => {
  // Each script's fixture is its own printed Mushaf: the Madani 604 pages / 8,820 lines, or the
  // IndoPak 16-line print's 548 pages / 8,598 lines.
  test('fixture covers every page and line of its print', () => {
    const pages = Object.values(DATA[script]);
    expect(pages).toHaveLength(mushafEdition(script).pageCount);
    expect(pages.reduce((n, p) => n + p.lines.length, 0)).toBe(script === 'indopak' ? 8598 : 8820);
    expect(Math.max(...pages.map((p) => p.lines.length))).toBeLessThanOrEqual(mushafEdition(script).gridLines);
  });

  test('no line is centred by width: only the printed Madani short lines are', () => {
    const centred = Object.values(DATA[script]).reduce((n, p) => n + p.centered.filter(Boolean).length, 0);
    if (script === 'indopak') expect(centred).toBe(0);
  });

  describe.each(SCREENS)('on $name', (screen) => {
    test.each([0.9, 1, 1.2])('at text size %s: nothing clips, justified lines are flush, block fits', (userScale) => {
      const s = setUp(screen, script, userScale);
      const bad: string[] = [];
      for (const [number, page] of Object.entries(DATA[script])) {
        const fit = fitMushafPageBox({
          lines: page.lines.map((widths, i) => ({ key: `L${i}`, widths, centered: page.centered[i] === true })),
          headers: page.headers,
          availableWidth: s.containerWidth,
          availableHeight: s.blockHeight,
          lineRatio: s.face.lineRatio,
          gridLines: s.gridLines,
          maxFontSize: s.maxFont,
          minFontSize: s.baseFont * 0.65,
        });
        if (fit.blockHeight > s.blockHeight + 0.5) bad.push(`p${number} height ${fit.blockHeight.toFixed(0)} > ${s.blockHeight}`);
        page.lines.forEach((widths, i) => {
          const f = fit.lines[i];
          const used = lineInkWidth(widths, fit.fontSize) + (widths.length - 1) * f.gap;
          if (used > s.containerWidth + 0.5) bad.push(`p${number} L${i + 1} overflow ${used.toFixed(1)} > ${s.containerWidth}`);
          // A device that shapes 3% wider than the table must still not clip: ink + minimum gaps fit.
          const worst = lineInkWidth(widths, fit.fontSize) * 1.03 + (widths.length - 1) * fit.fontSize * MUSHAF_MIN_GAP_RATIO;
          if (worst > s.containerWidth + 0.5) bad.push(`p${number} L${i + 1} tight ${worst.toFixed(1)} > ${s.containerWidth}`);
          // A genuinely short printed line (gap pinned at the sanity bound) is still set space-between
          // by the renderer, which fills the column; only the model's gap is capped.
          const capped = f.gap >= fit.fontSize * MUSHAF_MAX_GAP_RATIO - 1e-6;
          if (f.align === 'justify' && widths.length > 1 && !capped && Math.abs(used - s.containerWidth) > 0.75) {
            bad.push(`p${number} L${i + 1} not flush ${used.toFixed(1)} vs ${s.containerWidth}`);
          }
        });
      }
      expect(bad.slice(0, 10)).toEqual([]);
    });
  });
});

describe('mushafPageColumn', () => {
  const face = mushafFace('uthmani');
  test('never exceeds the room the screen gives, even with insets', () => {
    const { containerWidth, horizontalPad } = mushafPageColumn({
      pageWidth: 393, horizontalInset: 47, blockHeight: 700, lineRatio: face.lineRatio, script: 'uthmani', userScale: 1,
    });
    expect(containerWidth).toBeLessThanOrEqual(393 - 2 * 18 - 2 * 47);
    expect(containerWidth + 2 * horizontalPad).toBeCloseTo(393 - 2 * 47, 0);
  });
  test('a tablet gets a centred book-width column, not the full glass', () => {
    const { containerWidth, horizontalPad } = mushafPageColumn({
      pageWidth: 1024, horizontalInset: 0, blockHeight: 1200, lineRatio: face.lineRatio, script: 'uthmani', userScale: 1,
    });
    expect(containerWidth).toBeLessThanOrEqual(820);
    expect(horizontalPad).toBeGreaterThan(18);
  });
  test('a short landscape phone narrows the column instead of stretching lines across it', () => {
    const wide = mushafPageColumn({ pageWidth: 844, horizontalInset: 0, blockHeight: 800, lineRatio: face.lineRatio, script: 'uthmani', userScale: 1 });
    const short = mushafPageColumn({ pageWidth: 844, horizontalInset: 0, blockHeight: 300, lineRatio: face.lineRatio, script: 'uthmani', userScale: 1 });
    expect(short.containerWidth).toBeLessThan(wide.containerWidth);
  });
});
