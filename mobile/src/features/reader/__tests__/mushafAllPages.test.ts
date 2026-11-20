/**
 * Every printed page — not a handful of examples — must set without a clipped word and without
 * scattered spacing. The fixture holds the real word-to-word advance widths for all 604 pages,
 * derived from the API's page/line metadata and the shipped UthmanicHafs measurement table.
 * This is the page-by-page guard the brief asks for; it runs offline in CI.
 */
import pages from './fixtures/mushaf-page-widths.json';
import {
  fitMushafPageBox,
  MUSHAF_MEASURE_SIZE,
  MUSHAF_MAX_GAP_RATIO,
  MUSHAF_MIN_GAP_RATIO,
  MUSHAF_WORD_GAP_RATIO,
} from '../mushafLayout';
import { mushafFace } from '../script';

const FACE = mushafFace('uthmani');
const COLUMN = 353; // ~393pt iPhone less the pager's 40pt horizontal inset
const BLOCK_HEIGHT = 500; // portrait text block after the reserved chrome strips
const MAX_FONT = 27; // wordGeometry()'s default arabicFont

type PageFixture = { lines: number[][]; centered: boolean[] };
const fixture = pages as unknown as Record<string, PageFixture>;

function fitPage(data: PageFixture) {
  const lines = data.lines.map((widths, i) => ({
    key: `line-${i}`,
    widths,
    centered: data.centered[i] === true,
  }));
  return fitMushafPageBox({
    lines,
    availableWidth: COLUMN,
    availableHeight: BLOCK_HEIGHT,
    lineRatio: FACE.lineRatio,
    minFontSize: MAX_FONT * 0.65,
    maxFontSize: MAX_FONT,
  });
}

describe('every printed Mushaf page', () => {
  test('fixture covers all 604 pages', () => {
    expect(Object.keys(fixture)).toHaveLength(604);
    for (let page = 1; page <= 604; page++) {
      expect(fixture[String(page)]?.lines.length).toBeGreaterThan(0);
    }
  });

  test('no line overflows its column — no word is clipped on any page', () => {
    const failures: string[] = [];
    for (const [number, data] of Object.entries(fixture)) {
      const fit = fitPage(data);
      data.lines.forEach((widths, i) => {
        const line = fit.lines[i];
        const ink = widths.reduce((sum, w) => sum + w, 0) / MUSHAF_MEASURE_SIZE * fit.fontSize;
        const used = ink + Math.max(0, widths.length - 1) * line.gap;
        if (used > COLUMN + 0.5) {
          failures.push(`page ${number} line ${i + 1}: ${used.toFixed(1)} > ${COLUMN}`);
        }
      });
    }
    expect(failures).toEqual([]);
  });

  test('every justified line is flush with BOTH margins — no empty tail', () => {
    const short: string[] = [];
    for (const [number, data] of Object.entries(fixture)) {
      const fit = fitPage(data);
      data.lines.forEach((widths, i) => {
        const f = fit.lines[i];
        if (f.align !== 'justify') return; // short lines the print itself sets centred
        const ink = widths.reduce((sum, w) => sum + w, 0) / MUSHAF_MEASURE_SIZE * fit.fontSize;
        const used = ink + Math.max(0, widths.length - 1) * f.gap;
        if (Math.abs(COLUMN - used) > 0.5) {
          short.push(`page ${number} line ${i + 1}: ${used.toFixed(1)} vs ${COLUMN}`);
        }
      });
    }
    expect(short).toEqual([]);
  });

  test('every line keeps a tight, bounded word gap', () => {
    const loose: string[] = [];
    for (const [number, data] of Object.entries(fixture)) {
      const fit = fitPage(data);
      data.lines.forEach((widths, i) => {
        if (widths.length < 2) return;
        const gapRatio = fit.lines[i].gap / fit.fontSize;
        if (gapRatio < MUSHAF_MIN_GAP_RATIO - 1e-6 || gapRatio > MUSHAF_MAX_GAP_RATIO + 1e-6) {
          loose.push(`page ${number} line ${i + 1}: ${gapRatio.toFixed(3)}`);
        }
      });
    }
    expect(loose).toEqual([]);
  });

  test('no page is set below a readable size because of height alone', () => {
    const tiny: string[] = [];
    for (const [number, data] of Object.entries(fixture)) {
      const fit = fitPage(data);
      if (fit.fontSize < 15) tiny.push(`page ${number}: ${fit.fontSize.toFixed(1)}`);
    }
    expect(tiny).toEqual([]);
  });
});
