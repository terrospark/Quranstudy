// @ts-nocheck -- run with tsx; this monorepo's mobile tsconfig intentionally has no node types.
/**
 * Page-by-page, line-by-line audit of the printed Mushaf for EVERY script (Uthmani, Naskh,
 * Modern spelling, IndoPak) on a matrix of phone and tablet screens.
 *
 * It runs the app's real fit (`fitMushafPageBox`) on the shipped per-script width fixtures
 * (`__tests__/fixtures/mushaf-page-widths*.json`, built from the drawn string of every token with
 * the same width tables the app ships), with the same sizing chain `MushafPager` and
 * `MushafPageLayoutProvider` use. Run with the monorepo's tsx:
 *
 *   ../server/node_modules/.bin/tsx scripts/audit-mushaf-scripts.ts [report-path] [--fail]
 *
 * With `--fail` the process exits 1 on any hard failure, so it can gate CI.
 *
 * What it can prove: no word's ink leaves the column (even if a device shapes 3% wider than the
 * baked table), no justified line is short of the margin, the page block fits its height, and
 * how loose / small each page is. What it cannot: how the glyphs look on a device.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  fitMushafPageBox,
  lineInkWidth,
  MUSHAF_MAX_GAP_RATIO,
  MUSHAF_MIN_GAP_RATIO,
  mushafFallbackMaxFont,
  mushafPageColumn,
} from '../src/features/reader/mushafLayout';
import { mushafEdition } from '../src/features/reader/mushafEditions';
import { mushafFace, type Script } from '../src/features/reader/script';

const FIXTURES = path.join(__dirname, '../src/features/reader/__tests__/fixtures');
const args = process.argv.slice(2);
const FAIL_MODE = args.includes('--fail');
const reportPath = args.find((a) => !a.startsWith('--')) ?? '/home/erowmajor/Downloads/Jariya-Mushaf-Script-Audit.md';

type PageData = { lines: number[][]; centered: boolean[]; headers: number };
const FILES: Record<Script, string> = {
  uthmani: 'mushaf-page-widths.json',
  naskh: 'mushaf-page-widths-naskh.json',
  imlaei: 'mushaf-page-widths-imlaei.json',
  indopak: 'mushaf-page-widths-indopak.json',
};
const SCRIPT_LABEL: Record<Script, string> = {
  uthmani: 'Uthmani', naskh: 'Naskh', imlaei: 'Modern spelling', indopak: 'IndoPak',
};

interface Device {
  name: string; width: number; height: number; top: number; bottom: number; landscape?: boolean;
}
// Window size and the safe-area insets the reader sees (top ≈ inset + 8, bottom = inset + 4).
const DEVICES: Device[] = [
  { name: 'iPhone SE 320×568', width: 320, height: 568, top: 28, bottom: 4 },
  { name: 'Small Android 360×640', width: 360, height: 640, top: 32, bottom: 28 },
  { name: 'iPhone 8 375×667', width: 375, height: 667, top: 28, bottom: 4 },
  { name: 'iPhone 14 390×844', width: 390, height: 844, top: 55, bottom: 38 },
  { name: 'iPhone 15 Pro 393×852', width: 393, height: 852, top: 67, bottom: 38 },
  { name: 'Pixel 412×915', width: 412, height: 915, top: 32, bottom: 28 },
  { name: 'iPhone Pro Max 430×932', width: 430, height: 932, top: 67, bottom: 38 },
  { name: 'iPad mini 744×1133', width: 744, height: 1133, top: 32, bottom: 24 },
  { name: 'iPad 820×1180', width: 820, height: 1180, top: 32, bottom: 24 },
  { name: 'iPad Pro 12.9 1024×1366', width: 1024, height: 1366, top: 32, bottom: 24 },
  { name: 'Phone landscape 844×390', width: 844, height: 390, top: 8, bottom: 4, landscape: true },
  { name: 'iPad landscape 1180×820 (two-up)', width: 1180, height: 820, top: 32, bottom: 24, landscape: true },
];

const ARABIC_BASE = 27;
const TYPE_STEP = 0.025;
const snap = (s: number) => Math.floor(s / TYPE_STEP + 1e-6) * TYPE_STEP;

function layoutFor(device: Device, script: Script, userScale = 1) {
  const face = mushafFace(script);
  const twoUp = device.landscape && device.width >= 700 && device.height >= 520;
  const pageWidth = twoUp ? Math.floor(device.width / 2) : device.width;
  const compactLandscape = device.landscape && device.height < 500;
  const chrome = compactLandscape ? 54 : 84;
  const blockHeight = Math.max(0, device.height - device.top - device.bottom - chrome);
  // Exactly the chain MushafPager (column) and MushafPageLayoutProvider (font ceiling) run.
  const gridLines = mushafEdition(script).gridLines;
  const { containerWidth } = mushafPageColumn({
    pageWidth, horizontalInset: 0, blockHeight, lineRatio: face.lineRatio, script, userScale, gridLines,
  });
  const lineHeight = ARABIC_BASE * face.sizeFactor * face.lineRatio;
  const verticalFit = Math.min(1, blockHeight / Math.max(1, gridLines * lineHeight));
  const pageFontScale = snap(userScale * Math.max(verticalFit, 0.55));
  const baseFont = ARABIC_BASE * pageFontScale * face.sizeFactor;
  const maxFont = mushafFallbackMaxFont(containerWidth, baseFont);
  return { face, gridLines, containerWidth, blockHeight, baseFont, maxFont };
}

const SCATTER = 0.55; // gap/font above which a line reads as scattered
const NATIVE_DRIFT = 1.03; // device shaping up to 3% wider than the PIL-measured table

interface Row {
  script: Script; device: string; scale: number;
  pages: number; lines: number; justified: number;
  overflow: string[]; tight: string[]; short: string[]; heightOver: string[]; minGap: string[];
  sparse: number; scattered: number; worst: { page: number; line: number; gap: number; words: number }[];
  minFont: number; maxFont: number; smallPages: number; blockOver: number;
}

function auditOne(script: Script, device: Device, data: Record<string, PageData>, scale: number): Row {
  const L = layoutFor(device, script, scale);
  const row: Row = {
    script, device: device.name, scale, pages: 0, lines: 0, justified: 0,
    overflow: [], tight: [], short: [], heightOver: [], minGap: [], sparse: 0, scattered: 0, worst: [],
    minFont: Infinity, maxFont: 0, smallPages: 0, blockOver: 0,
  };
  for (const [pageKey, page] of Object.entries(data)) {
    const fit = fitMushafPageBox({
      lines: page.lines.map((widths, i) => ({ key: `L${i + 1}`, widths, centered: page.centered[i] === true })),
      headers: page.headers,
      availableWidth: L.containerWidth,
      availableHeight: L.blockHeight,
      lineRatio: L.face.lineRatio,
      gridLines: L.gridLines,
      maxFontSize: L.maxFont,
      minFontSize: L.baseFont * 0.65,
    });
    const font = fit.fontSize;
    row.pages++;
    row.minFont = Math.min(row.minFont, font);
    row.maxFont = Math.max(row.maxFont, font);
    if (font < 20 * (L.baseFont / ARABIC_BASE || 1) && L.baseFont >= 20) row.smallPages++;
    if (fit.blockHeight > L.blockHeight + 0.5) { row.blockOver++; row.heightOver.push(`p${pageKey}: ${fit.blockHeight.toFixed(0)} > ${L.blockHeight.toFixed(0)}`); }
    page.lines.forEach((widths, i) => {
      const f = fit.lines[i];
      row.lines++;
      const ink = lineInkWidth(widths, font);
      const gap = f.gap;
      const used = ink + Math.max(0, widths.length - 1) * gap;
      const tag = `p${pageKey} L${i + 1}`;
      if (used > L.containerWidth + 0.5) row.overflow.push(`${tag}: ${used.toFixed(1)} > ${L.containerWidth}`);
      // If the device shapes 3% wider than the baked table, the ink plus the minimum gaps must still fit.
      const worstCase = ink * NATIVE_DRIFT + Math.max(0, widths.length - 1) * font * MUSHAF_MIN_GAP_RATIO;
      if (worstCase > L.containerWidth + 0.5) row.tight.push(`${tag}: ${worstCase.toFixed(1)} > ${L.containerWidth}`);
      if (f.gap / fit.fontSize < MUSHAF_MIN_GAP_RATIO - 1e-6 && widths.length > 1) row.minGap.push(`${tag}: ${(f.gap / fit.fontSize).toFixed(3)}`);
      if (f.align === 'justify' && widths.length > 1) {
        row.justified++;
        // A line whose gap hit the sanity cap is a genuinely short printed line (two or three words,
        // under ~6em of ink). The renderer sets it `space-between`, as quran.com does, so it still
        // reaches both margins; only the model value stops at the cap. Count it, don't fail it.
        const capped = f.gap >= font * MUSHAF_MAX_GAP_RATIO - 1e-6;
        if (capped) row.sparse++;
        else if (Math.abs(used - L.containerWidth) > 0.75) row.short.push(`${tag}: ${used.toFixed(1)} vs ${L.containerWidth}`);
        const ratio = f.gap / fit.fontSize;
        if (ratio > SCATTER) {
          row.scattered++;
          row.worst.push({ page: Number(pageKey), line: i + 1, gap: ratio, words: widths.length });
        }
      }
    });
  }
  row.worst.sort((a, b) => b.gap - a.gap);
  row.worst = row.worst.slice(0, 5);
  return row;
}

const rows: Row[] = [];
const data: Partial<Record<Script, Record<string, PageData>>> = {};
for (const script of Object.keys(FILES) as Script[]) {
  data[script] = JSON.parse(fs.readFileSync(path.join(FIXTURES, FILES[script]), 'utf8'));
}
for (const script of Object.keys(FILES) as Script[]) {
  for (const device of DEVICES) rows.push(auditOne(script, device, data[script]!, 1));
}
// A larger and a smaller reader text size, on the two extremes of phone width.
for (const script of Object.keys(FILES) as Script[]) {
  for (const device of [DEVICES[0], DEVICES[4]]) {
    for (const scale of [0.9, 1.2]) rows.push(auditOne(script, device, data[script]!, scale));
  }
}

const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : '—');
const hard = rows.filter((r) => r.overflow.length || r.short.length || r.minGap.length || r.heightOver.length);
const tightRows = rows.filter((r) => r.tight.length);

const out: string[] = [];
out.push('# Jariya Mushaf — all-scripts, all-screens layout audit');
out.push('');
out.push(`Generated by \`mobile/scripts/audit-mushaf-scripts.ts\`. ${rows.length} (script × screen × text-size) combinations,`);
out.push(`${rows.reduce((s, r) => s + r.lines, 0).toLocaleString()} line placements. Each page is run through the app's real \`fitMushafPageBox\`.`);
out.push('');
out.push('## Verdict');
out.push('');
out.push(hard.length === 0
  ? '- **Hard checks: PASS** — no line overflows its column, every justified line is flush with both margins, no page block overflows its height, no word gap collapses below the minimum.'
  : `- **Hard checks: FAIL** in ${hard.length} combination(s) — see the failure list below.`);
out.push(tightRows.length === 0
  ? '- **Native-shaping margin: PASS** — even if a device shapes every word 3% wider than the baked table, ink plus minimum gaps still fits every line.'
  : `- **Native-shaping margin: ${tightRows.length} combination(s)** have lines that would clip if a device shaped 3% wider than the table.`);
out.push('');
out.push('## Scripts × screens');
out.push('');
out.push('| Script | Screen | Text | Font pt (min–max) | Overflow | Tight (+3%) | Not flush | Short printed lines (>4em gaps) | Scattered lines | Height over |');
out.push('|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  out.push(`| ${SCRIPT_LABEL[r.script]} | ${r.device} | ${r.scale === 1 ? '100%' : `${Math.round(r.scale * 100)}%`} | ${r.minFont.toFixed(1)}–${r.maxFont.toFixed(1)} | ${r.overflow.length} | ${r.tight.length} | ${r.short.length} | ${r.sparse} | ${r.scattered} (${pct(r.scattered, r.justified)}) | ${r.blockOver} |`);
}
out.push('');
out.push('## Loosest lines (worst 5 per script on iPhone 15 Pro, 100%)');
out.push('');
for (const script of Object.keys(FILES) as Script[]) {
  const r = rows.find((x) => x.script === script && x.device.startsWith('iPhone 15 Pro') && x.scale === 1)!;
  out.push(`- **${SCRIPT_LABEL[script]}** — ` + r.worst.map((w) => `p${w.page} L${w.line} (${w.words} words, gap ${w.gap.toFixed(2)}×font)`).join('; '));
}
if (hard.length || tightRows.length) {
  out.push('');
  out.push('## Failures (first 8 per combination)');
  for (const r of [...new Set([...hard, ...tightRows])]) {
    out.push('');
    out.push(`### ${SCRIPT_LABEL[r.script]} · ${r.device} · ${Math.round(r.scale * 100)}%`);
    for (const [label, list] of [['Overflow', r.overflow], ['Not flush', r.short], ['Gap below minimum', r.minGap], ['Height', r.heightOver], ['Tight (+3%)', r.tight]] as const) {
      if (list.length) out.push(`- ${label} (${list.length}): ${list.slice(0, 8).join('; ')}`);
    }
  }
}
fs.writeFileSync(reportPath, out.join('\n') + '\n');
console.log(out.slice(0, 12).join('\n'));
console.log(`\nreport: ${reportPath}`);
console.log(`hard-fail combos: ${hard.length}, tight combos: ${tightRows.length}`);
if (FAIL_MODE && hard.length) process.exit(1);
