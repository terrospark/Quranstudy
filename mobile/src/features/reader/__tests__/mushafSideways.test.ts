/**
 * The printed page on a phone held sideways: the width sets the text, over every page of both
 * prints, and nothing about an upright page or a tablet moves.
 */
import { createHash } from 'node:crypto';
import qcfWidths from './fixtures/qcf-line-widths.json';
import uthmani from './fixtures/mushaf-page-widths.json';
import naskh from './fixtures/mushaf-page-widths-naskh.json';
import imlaei from './fixtures/mushaf-page-widths-imlaei.json';
import indopak from './fixtures/mushaf-page-widths-indopak.json';
import * as layout from '../mushafLayout';
import { isMushafLineCentered } from '../MushafLines';
import { mushafEdition } from '../mushafEditions';
import { mushafFace } from '../script';
import type { Script } from '../readerSettings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const { fitMushafPageBox, fitQcfPageBox, lineInkWidth, mushafFallbackMaxFont, mushafPageColumn } = layout;

type PageFixture = { lines: number[][]; centered: boolean[]; headers: number };
const DATA = { uthmani, naskh, imlaei, indopak } as unknown as Record<Script, Record<string, PageFixture>>;
const SCRIPTS = Object.keys(DATA) as Script[];
const QCF = Object.entries(qcfWidths as unknown as Record<string, [number, number, number][]>);
const qcfLines = (page: number, rows: [number, number, number][]) =>
  rows.map(([line, words]) => ({ key: `L${line}`, words, centered: isMushafLineCentered(page, line) }));

describe('upright pages and tablets are set exactly as before', () => {
  // [width, height, top, bottom, two-up]
  const UPRIGHT = [
    [320, 568, 28, 4], [360, 640, 112, 4], [393, 852, 171, 38], [430, 932, 171, 38], [820, 1180, 32, 24], [1024, 1366, 32, 24], [590, 820, 32, 24], [683, 1024, 32, 24],
  ];
  const everyFit = () => {
    const hash = createHash('sha256');
    for (const [width, height, top, bottom] of UPRIGHT) {
      const blockHeight = height! - top! - bottom! - layout.mushafChromeHeight(false);
      for (const script of SCRIPTS) {
        const face = mushafFace(script);
        const { gridLines } = mushafEdition(script);
        for (const userScale of [0.8, 1, 1.4]) {
          const column = mushafPageColumn({ pageWidth: width!, horizontalInset: 0, blockHeight, lineRatio: face.lineRatio, script, userScale, gridLines });
          hash.update(JSON.stringify(column));
          const base = 30 * userScale;
          for (const [number, page] of Object.entries(DATA[script])) {
            hash.update(number + JSON.stringify(fitMushafPageBox({
              lines: page.lines.map((widths, i) => ({ key: `L${i}`, widths, centered: page.centered[i] === true })),
              headers: page.headers,
              availableWidth: column.containerWidth,
              availableHeight: blockHeight,
              gridLines,
              lineRatio: face.lineRatio,
              maxFontSize: mushafFallbackMaxFont(column.containerWidth, base),
            })));
          }
          if (script !== 'uthmani') continue;
          for (const [number, rows] of QCF) {
            hash.update(number + JSON.stringify(fitQcfPageBox({
              pageNumber: Number(number),
              lines: qcfLines(Number(number), rows),
              headers: DATA.uthmani[number]!.headers,
              availableWidth: column.containerWidth,
              availableHeight: blockHeight,
              maxFontSize: base * 1.15,
            })));
          }
        }
      }
    }
    return hash.digest('hex');
  };
  it('every page of every script, at three text sizes, on eight screens', () => {
    // Taken from the layout before the sideways page was built (d0252f2d).
    expect(everyFit()).toBe('1531fb0184de00abb48aa73c387a5dbf2044860c42dc99d7081d3f2cb785c379');
  });
});

const PHONES = [
  { name: '852x393', width: 852, height: 393, inset: 59, font: 36 },
  { name: '844x390', width: 844, height: 390, inset: 47, font: 36 },
  { name: '932x430, with the side rail', width: 932, height: 430, inset: 59, font: 36 },
  { name: '667x375', width: 667, height: 375, inset: 0, font: 36 },
  { name: '568x320', width: 568, height: 320, inset: 0, font: 32 },
];

describe.each(PHONES)('sideways at $name', ({ width, height, inset, font }) => {
  const column = (script: Script, userScale = 1) =>
    layout.mushafSidewaysColumn({ pageWidth: width, horizontalInset: inset, script, userScale });

  it('is a phone held sideways', () => {
    expect(layout.isSidewaysPhone(width, height)).toBe(true);
    expect(layout.isSidewaysPhone(height, width)).toBe(false);
  });

  it('sets every page of the page fonts large, inside the column', () => {
    const { containerWidth } = column('uthmani');
    const bad: string[] = [];
    for (const [number, rows] of QCF) {
      const page = Number(number);
      const fit = fitQcfPageBox({
        pageNumber: page, lines: qcfLines(page, rows), headers: DATA.uthmani[number]!.headers,
        availableWidth: containerWidth, maxFontSize: layout.MUSHAF_SIDEWAYS_FONT,
      });
      const widest = Math.max(...rows.map(([, , em]) => em)) * fit.fontSize;
      if (widest > containerWidth) bad.push(`p${page} ${widest.toFixed(1)} > ${containerWidth}`);
      if (fit.fontSize < font - 0.8 || fit.fontSize > 36) bad.push(`p${page} font ${fit.fontSize.toFixed(1)}`);
      if (Math.abs(fit.lineBox / fit.fontSize - layout.QCF_LINE_RATIO) > 1e-9) bad.push(`p${page} ratio`);
    }
    expect(bad).toEqual([]);
  });

  it.each(SCRIPTS)('%s: no line of any page leaves the column at any text size', (script) => {
    const bad: string[] = [];
    for (const userScale of [0.75, 1, 1.4]) {
      const { containerWidth } = column(script, userScale);
      for (const [number, page] of Object.entries(DATA[script])) {
        const fit = fitMushafPageBox({
          lines: page.lines.map((widths, i) => ({ key: `L${i}`, widths, centered: page.centered[i] === true })),
          headers: page.headers, availableWidth: containerWidth, gridLines: mushafEdition(script).gridLines,
          lineRatio: mushafFace(script).lineRatio, maxFontSize: layout.MUSHAF_SIDEWAYS_FONT,
        });
        page.lines.forEach((widths, i) => {
          const used = lineInkWidth(widths, fit.fontSize) + (widths.length - 1) * fit.lines[i]!.gap;
          if (used > containerWidth + 0.5) bad.push(`p${number} L${i + 1} at ${userScale}`);
        });
      }
    }
    expect(bad).toEqual([]);
  });

  it('centres the column, clear of the safe edges and the side rail', () => {
    for (const script of SCRIPTS) {
      const { containerWidth, horizontalPad } = column(script);
      expect(containerWidth + 2 * horizontalPad).toBeCloseTo(width - 2 * inset, 5);
      expect(horizontalPad).toBeGreaterThanOrEqual(18);
      if (width >= layout.MUSHAF_RAIL.from) expect(inset + horizontalPad).toBeGreaterThan(layout.MUSHAF_RAIL.width);
    }
  });

  it('smaller text narrows the column; larger text never overfills it', () => {
    expect(column('uthmani', 0.75).containerWidth).toBeLessThan(column('uthmani').containerWidth);
    expect(column('uthmani', 1.4).containerWidth).toBeLessThanOrEqual(width - 2 * inset);
  });
});

it('tablets are never a phone held sideways, whole or split', () => {
  for (const [w, h] of [[1180, 820], [1366, 1024], [820, 1180], [590, 820], [393, 1024], [1024, 768], [744, 1133]] as const) {
    expect(layout.isSidewaysPhone(w, h)).toBe(false);
  }
});
