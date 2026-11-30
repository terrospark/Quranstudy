// @ts-nocheck -- run with tsx; this monorepo's mobile tsconfig intentionally has no node types.
/**
 * Line-by-line, page-by-page audit of the printed Mushaf layout.
 *
 * Uses the REAL fit (`fitMushafPageBox`) and the REAL shipped Uthmani word-width fixture for all
 * 604 pages, so it can never drift from what the app draws. Run with the monorepo's tsx:
 *
 *   ../server/node_modules/.bin/tsx scripts/audit-mushaf-lines.ts [report-path]
 *
 * The default report path is ~/Downloads/Jariya-Mushaf-Line-Audit.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  fitMushafPageBox,
  lineInkWidth,
  MUSHAF_MEASURE_SIZE,
  MUSHAF_MAX_GAP_RATIO,
  MUSHAF_MIN_GAP_RATIO,
} from '../src/features/reader/mushafLayout';
import { mushafFace } from '../src/features/reader/script';

const fixturePath = path.join(__dirname, '../src/features/reader/__tests__/fixtures/mushaf-page-widths.json');
const reportPath = process.argv[2] ?? '/home/erowmajor/Downloads/Jariya-Mushaf-Line-Audit.md';
const pages = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as Record<string, {
  lines: number[][]; centered: boolean[];
}>;

const COLUMN = 353; // 393pt iPhone less the pager's 40pt inset
const BLOCK_HEIGHT = 500; // portrait text block after the reserved chrome strips
const MAX_FONT = 27; // wordGeometry()'s default arabicFont
const FACE = mushafFace('uthmani');

let totalLines = 0;
let justified = 0;
let centered = 0;
let overflowing = 0;
let short = 0;
let scattered = 0;
const rows: string[] = ['| Page | Line | Words | Font | Ink pt | Gap/pt | Gap/font | Used pt | Align |', '|---|---|---|---|---|---|---|---|---|'];

for (let page = 1; page <= 604; page++) {
  const data = pages[String(page)];
  if (!data) continue;
  const lines = data.lines.map((widths, i) => ({ key: `L${i + 1}`, widths, centered: data.centered[i] === true }));
  const fit = fitMushafPageBox({
    lines,
    availableWidth: COLUMN,
    availableHeight: BLOCK_HEIGHT,
    lineRatio: FACE.lineRatio,
    minFontSize: MAX_FONT * 0.65,
    maxFontSize: MAX_FONT,
  });
  data.lines.forEach((widths, i) => {
    totalLines++;
    const f = fit.lines[i];
    const ink = lineInkWidth(widths, fit.fontSize);
    const used = ink + Math.max(0, widths.length - 1) * f.gap;
    const gapRatio = widths.length > 1 ? f.gap / fit.fontSize : 0;
    const ok = used <= COLUMN + 0.5 && (f.align !== 'justify' || Math.abs(COLUMN - used) <= 0.5);
    if (used > COLUMN + 0.5) overflowing++;
    if (f.align === 'center') centered++;
    else {
      justified++;
      if (COLUMN - used > 0.5) short++;
      if (gapRatio > 0.55) scattered++;
    }
    rows.push(`| ${page} | ${i + 1} | ${widths.length} | ${fit.fontSize.toFixed(1)} | ${ink.toFixed(1)} | ${f.gap.toFixed(2)} | ${gapRatio.toFixed(3)} | ${used.toFixed(1)} | ${ok ? f.align : '**' + f.align + '**'} |`);
  });
}

const summary = [
  '# Mushaf line-by-line alignment audit',
  '',
  `All 604 printed pages, ${totalLines} lines. Fit: real \`fitMushafPageBox\`, column ${COLUMN}pt, block ${BLOCK_HEIGHT}pt, Uthmani line ratio ${FACE.lineRatio}.`,
  '',
  `- Justified (flush left + right): ${justified}`,
  `- Centred (short lines the print sets centred): ${centered}`,
  `- Lines overflowing the column: ${overflowing}`,
  `- Justified lines short of the right margin: ${short}`,
  `- Justified lines with gap > 0.55 x font: ${scattered}`,
  `- Gap bounds enforced: [${MUSHAF_MIN_GAP_RATIO}, ${MUSHAF_MAX_GAP_RATIO}] x font`,
  '',
  '## Per-line detail',
  '',
  ...rows,
  '',
].join('\n');

fs.writeFileSync(reportPath, summary);
console.log(`Wrote ${reportPath}`);
console.log(`lines=${totalLines} justified=${justified} centered=${centered} overflow=${overflowing} short=${short} scattered=${scattered}`);
if (overflowing || short) process.exitCode = 1;
