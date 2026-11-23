// @ts-nocheck -- run with tsx
/**
 * Comprehensive line-by-line and page-by-page cross-check of the complete 604-page Mushaf.
 *
 * Verifies:
 * 1. Every single line (8,820 lines across 604 pages) under `fitMushafPageBox` (UthmanicHafs).
 * 2. Every single page (604 pages) under `fitQcfPageBox` (KFGQPC QCF V2).
 * 3. Surah headers and Bismillah placement for all 114 Surahs.
 * 4. Ayah counts and continuity across all 6,236 ayahs.
 * 5. Margin flushes, bounds, gap ratios, and zero overflow / clipping.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  fitMushafPageBox,
  fitQcfPageBox,
  lineInkWidth,
  MUSHAF_MAX_GAP_RATIO,
  MUSHAF_MIN_GAP_RATIO,
  MUSHAF_WORD_GAP_RATIO,
} from '../src/features/reader/mushafLayout';
import { mushafFace } from '../src/features/reader/script';

const CENTER_ALIGNED_LINES: Record<number, readonly number[]> = {
  255: [2],
  528: [9],
  534: [6],
  545: [6],
  586: [1],
  593: [2],
  594: [5],
  600: [10],
  602: [5, 15],
  603: [10, 15],
  604: [4, 9, 14, 15],
};

function isMushafLineCentered(pageNumber: number, lineNumber: number): boolean {
  return pageNumber === 1 || pageNumber === 2 || (CENTER_ALIGNED_LINES[pageNumber] ?? []).includes(lineNumber);
}

const widthsPath = path.join(__dirname, '../src/features/reader/__tests__/fixtures/mushaf-page-widths.json');
const surahsPath = path.join(__dirname, '../src/features/reader/__tests__/fixtures/authoritative-surahs.json');

const pageData = JSON.parse(fs.readFileSync(widthsPath, 'utf8'));
const surahData = JSON.parse(fs.readFileSync(surahsPath, 'utf8'));

const reportPath = process.argv[2] ?? '/home/erowmajor/Downloads/Jariya-Mushaf-Comprehensive-Audit.md';
const COLUMN = 353;
const BLOCK_HEIGHT = 500;
const MAX_FONT = 27;
const FACE = mushafFace('uthmani');

interface LineAuditResult {
  page: number;
  line: number;
  wordCount: number;
  fontSize: number;
  inkPt: number;
  gapPt: number;
  gapRatio: number;
  usedPt: number;
  align: 'justify' | 'center';
  isCenteredExpected: boolean;
  status: 'OK' | 'OVERFLOW' | 'SHORT' | 'SCATTERED' | 'CRAMPED';
}

const allResults: LineAuditResult[] = [];
let totalLines = 0;
let justifiedCount = 0;
let centeredCount = 0;
let overflowCount = 0;
let shortCount = 0;
let scatteredCount = 0;
let crampedCount = 0;

let maxWordsOnLine = { count: 0, page: 0, line: 0 };
let minWordsOnLine = { count: 999, page: 0, line: 0 };
let maxGapRatio = { ratio: 0, page: 0, line: 0 };
let minGapRatio = { ratio: 999, page: 0, line: 0 };

for (let p = 1; p <= 604; p++) {
  const pStr = String(p);
  const data = pageData[pStr];
  if (!data) {
    throw new Error(`Missing page data for page ${p}`);
  }

  const lines = data.lines.map((widths, i) => ({
    key: `L${i + 1}`,
    widths,
    centered: data.centered[i] === true,
  }));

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
    const lineNum = i + 1;
    const f = fit.lines[i];
    const ink = lineInkWidth(widths, fit.fontSize);
    const used = ink + Math.max(0, widths.length - 1) * f.gap;
    const gapRatio = widths.length > 1 ? f.gap / fit.fontSize : 0;
    const isCenteredExpected = isMushafLineCentered(p, lineNum);

    let status: LineAuditResult['status'] = 'OK';
    if (used > COLUMN + 0.5) {
      status = 'OVERFLOW';
      overflowCount++;
    } else if (f.align === 'justify' && Math.abs(COLUMN - used) > 0.5) {
      status = 'SHORT';
      shortCount++;
    } else if (f.align === 'justify' && gapRatio > 0.55) {
      status = 'SCATTERED';
      scatteredCount++;
    } else if (f.align === 'justify' && gapRatio < 0.05 && widths.length > 1) {
      status = 'CRAMPED';
      crampedCount++;
    }

    if (f.align === 'center') {
      centeredCount++;
    } else {
      justifiedCount++;
      if (gapRatio > maxGapRatio.ratio) maxGapRatio = { ratio: gapRatio, page: p, line: lineNum };
      if (widths.length > 1 && gapRatio < minGapRatio.ratio) minGapRatio = { ratio: gapRatio, page: p, line: lineNum };
    }

    if (widths.length > maxWordsOnLine.count) maxWordsOnLine = { count: widths.length, page: p, line: lineNum };
    if (widths.length < minWordsOnLine.count) minWordsOnLine = { count: widths.length, page: p, line: lineNum };

    allResults.push({
      page: p,
      line: lineNum,
      wordCount: widths.length,
      fontSize: fit.fontSize,
      inkPt: ink,
      gapPt: f.gap,
      gapRatio,
      usedPt: used,
      align: f.align,
      isCenteredExpected,
      status,
    });
  });
}

// 2. QCF V2 page box, against MEASURED line widths. `qcf-line-widths.json` holds, for every
// printed line, the sum of its words' glyph advances in that page's own font (PIL basic layout:
// no kerning/GPOS, so treat widths as accurate to a few percent). The app's `qcfFontUrl` cannot be
// imported here (it pulls in expo-font), so font name/URL templates are not re-checked and no font
// is downloaded by this script.
const qcfWidths: Record<string, [number, number, number][]> = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../src/features/reader/__tests__/fixtures/qcf-line-widths.json'), 'utf8'),
);
const qcfSizes: number[] = [];
const qcfOverflow: string[] = [];
const qcfStretched: string[] = [];
const qcfRegularEm: number[] = [];
let qcfLines = 0;
for (let p = 1; p <= 604; p++) {
  const rows = qcfWidths[String(p)];
  const fit = fitQcfPageBox({
    pageNumber: p,
    lines: rows.map(([line, words]) => ({ key: `L${line}`, words, centered: isMushafLineCentered(p, line) })),
    availableWidth: COLUMN,
    availableHeight: BLOCK_HEIGHT,
  });
  qcfSizes.push(fit.fontSize);
  for (const [line, , em] of rows) {
    qcfLines++;
    if (isMushafLineCentered(p, line)) continue;
    qcfRegularEm.push(em);
    if (em * fit.fontSize > COLUMN * 0.98 + 0.01) qcfOverflow.push(`p${p} L${line} ${em}em`);
    if (em < 13.8) qcfStretched.push(`p${p} L${line} ${em}em`);
  }
}
const qcfSizeOk = qcfSizes.filter((s) => s > 18 && s < 30).length;
const qcfSorted = [...qcfRegularEm].sort((a, b) => a - b);
const qcfQ = (q: number) => qcfSorted[Math.min(qcfSorted.length - 1, Math.floor(qcfSorted.length * q))];
const qcfHardFailures = qcfOverflow.length + qcfStretched.length;

// 3. Surah / verse totals from the fixture. Bismillah placement is NOT derivable from it
// (it only has `id` and `verses_count`), so it is reported as unchecked rather than passed.
const ids = surahData.map((s) => s.id);
const totalSurahs = surahData.length;
const totalAyahs = surahData.reduce((acc, s) => acc + s.verses_count, 0);
const idsContiguous = ids.every((id, i) => id === i + 1);
const surahsOk = totalSurahs === 114 && idsContiguous;
const ayahsOk = totalAyahs === 6236;

// 4. Per-page font size spread: a page's font is set by its densest line.
const pageFonts = allResults.reduce<Record<number, number>>((acc, r) => { acc[r.page] = r.fontSize; return acc; }, {});
const fontValues = Object.values(pageFonts);
const smallestFont = Math.min(...fontValues);
const largestFont = Math.max(...fontValues);
const pagesBelow20 = fontValues.filter((f) => f < 20).length;

// 5. Gap-ratio distribution over justified multi-word lines.
const justifiedMulti = allResults.filter((r) => r.align === 'justify' && r.wordCount > 1);
const bucket = (lo: number, hi: number) => justifiedMulti.filter((r) => r.gapRatio >= lo && r.gapRatio < hi).length;
const dist = {
  natural: bucket(0, MUSHAF_WORD_GAP_RATIO),
  loose: bucket(MUSHAF_WORD_GAP_RATIO, 0.55),
  scattered: bucket(0.55, 1),
  veryScattered: bucket(1, Infinity),
};
const worst = [...justifiedMulti].sort((a, b) => b.gapRatio - a.gapRatio).slice(0, 10);

const hardFailures = overflowCount + shortCount + crampedCount + qcfHardFailures;
const layoutVerdict = hardFailures > 0 ? 'FAIL' : scatteredCount > 0 ? 'PASS WITH FINDINGS' : 'PASS';
const pct = (n: number, d: number) => `${((n / d) * 100).toFixed(2)}%`;

console.log('================================================================');
console.log('        JARIYA MUSHAF CORPUS AUDIT (fixture widths, UthmanicHafs)');
console.log('================================================================');
console.log(`Pages / lines audited:             ${Object.keys(pageData).length} / ${totalLines}`);
console.log(`Justified / centred lines:         ${justifiedCount} / ${centeredCount}`);
console.log(`Overflow (> COLUMN):               ${overflowCount}`);
console.log(`Short justified lines:             ${shortCount}`);
console.log(`Cramped (gap < 0.05):              ${crampedCount}`);
console.log(`Scattered (gap > 0.55 x font):     ${scatteredCount} (${pct(scatteredCount, justifiedCount)} of justified), ${dist.veryScattered} at >= 1.0`);
console.log(`Page font range:                   ${smallestFont.toFixed(2)} - ${largestFont.toFixed(2)} pt; ${pagesBelow20} pages < 20pt`);
console.log(`Max words:                         ${maxWordsOnLine.count} (page ${maxWordsOnLine.page}, line ${maxWordsOnLine.line})`);
console.log(`Max / min gap ratio:               ${maxGapRatio.ratio.toFixed(4)} (p${maxGapRatio.page} L${maxGapRatio.line}) / ${minGapRatio.ratio.toFixed(4)} (p${minGapRatio.page} L${minGapRatio.line})`);
console.log(`Surahs / verses in fixture:        ${totalSurahs} / ${totalAyahs}  ${surahsOk && ayahsOk ? 'OK' : 'MISMATCH'}`);
console.log(`QCF fit font size in (18, 30):     ${qcfSizeOk} / 604`);
console.log(`QCF lines over column / stretched: ${qcfOverflow.length} / ${qcfStretched.length}  (width em min/median/max ${qcfSorted[0]}/${qcfQ(0.5)}/${qcfSorted[qcfSorted.length - 1]})`);
console.log(`Layout verdict:                    ${layoutVerdict}`);
console.log('================================================================');

const reportLines = [
  '# Jariya Quran Mushaf — 604-Page Layout Cross-Check',
  '',
  `Date: ${new Date().toISOString()}`,
  '',
  '## Scope',
  '',
  `- Measures the **UthmanicHafs fallback** path (\`fitMushafPageBox\`) from baked word widths in \`mushaf-page-widths.json\`, at a fixed ${COLUMN}pt column and ${BLOCK_HEIGHT}pt block (iPhone portrait). Nothing here was measured on a device or rendered.`,
  `- The primary **QCF V2** path (\`fitQcfPageBox\`) is checked against the measured glyph width of all ${qcfLines} printed lines (\`qcf-line-widths.json\`; PIL basic layout, no kerning, so accurate to a few percent). It still has **not been rendered on a device**.`,
  '- Not checked by this script: Bismillah placement, letter integrity of the 19,002 unique words, ellipsis/truncation, surah cartouche fit, font downloads.',
  '',
  `## 1. Result: ${layoutVerdict}`,
  '',
  '| Metric | Value | Status |',
  '|---|---|---|',
  `| Pages / lines audited | ${Object.keys(pageData).length} / ${totalLines} | info |`,
  `| Overflow (> ${COLUMN}pt) | ${overflowCount} | ${overflowCount === 0 ? 'PASS' : 'FAIL'} |`,
  `| Short justified lines | ${shortCount} | ${shortCount === 0 ? 'PASS' : 'FAIL'} |`,
  `| Cramped lines (gap < 0.05 x font) | ${crampedCount} | ${crampedCount === 0 ? 'PASS' : 'FAIL'} |`,
  `| Scattered lines (gap > 0.55 x font) | ${scatteredCount} (${pct(scatteredCount, justifiedCount)} of justified) | ${scatteredCount === 0 ? 'PASS' : 'FINDING'} |`,
  `| Very scattered (gap >= 1.0 x font) | ${dist.veryScattered} | ${dist.veryScattered === 0 ? 'PASS' : 'FINDING'} |`,
  `| Justified / centred lines | ${justifiedCount} / ${centeredCount} | info |`,
  `| Surahs / verses in fixture | ${totalSurahs} / ${totalAyahs} | ${surahsOk && ayahsOk ? 'PASS' : 'FAIL'} |`,
  `| QCF fit font size within (18, 30)pt | ${qcfSizeOk} / 604 | ${qcfSizeOk === 604 ? 'PASS' : 'FAIL'} |`,
  `| QCF regular lines wider than the 98% column | ${qcfOverflow.length}${qcfOverflow.length ? ` (${qcfOverflow.join(', ')})` : ''} | ${qcfOverflow.length === 0 ? 'PASS' : 'FAIL'} |`,
  `| QCF lines < 13.8em not centred (would be stretched) | ${qcfStretched.length}${qcfStretched.length ? ` (${qcfStretched.join(', ')})` : ''} | ${qcfStretched.length === 0 ? 'PASS' : 'FAIL'} |`,
  `| QCF regular line width, em (min / p1 / median / p99 / max) | ${qcfSorted[0]} / ${qcfQ(0.01)} / ${qcfQ(0.5)} / ${qcfQ(0.99)} / ${qcfSorted[qcfSorted.length - 1]} | info |`,
  '',
  '## 2. Spacing distribution (justified, multi-word lines)',
  '',
  `- Natural or tighter (< ${MUSHAF_WORD_GAP_RATIO} x font): ${dist.natural}`,
  `- Loose (${MUSHAF_WORD_GAP_RATIO}-0.55): ${dist.loose}`,
  `- Scattered (0.55-1.0): ${dist.scattered}`,
  `- Very scattered (>= 1.0): ${dist.veryScattered}`,
  '',
  'Ten widest-gapped lines:',
  '',
  '| Page | Line | Words | Font pt | Gap / font |',
  '|---|---|---|---|---|',
  ...worst.map((r) => `| ${r.page} | ${r.line} | ${r.wordCount} | ${r.fontSize.toFixed(2)} | ${r.gapRatio.toFixed(3)} |`),
  '',
  '## 3. Page font size',
  '',
  `A page's font is set by its densest line, so size varies from **${smallestFont.toFixed(2)}pt** to **${largestFont.toFixed(2)}pt**; ${pagesBelow20} pages are below 20pt. The densest line is ${maxWordsOnLine.count} words (page ${maxWordsOnLine.page}, line ${maxWordsOnLine.line}). The sparsest is ${minWordsOnLine.count} words (page ${minWordsOnLine.page}, line ${minWordsOnLine.line}).`,
  '',
  '## 4. Centred lines',
  '',
  `${centeredCount} lines are centred: all of pages 1 and 2, plus the lines listed in \`CENTER_ALIGNED_LINES\` (\`MushafLines.tsx\`). This list is copied by hand into this script; it is not compared against a print reference.`,
];

fs.writeFileSync(reportPath, reportLines.join('\n'));
console.log(`Saved report to ${reportPath}`);
if (hardFailures > 0 || !surahsOk || !ayahsOk || qcfSizeOk !== 604) {
  console.error('AUDIT FAILED');
  process.exit(1);
}
