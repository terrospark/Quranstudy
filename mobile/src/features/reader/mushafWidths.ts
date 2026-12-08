import { MUSHAF_MEASURE_SIZE } from './mushafLayout';
import { hasWidthTable, readWidthTable, readWidthTableSync, type WidthTable } from './widthTableSource';

/**
 * Advance widths for every string the printed Mushaf can draw, measured once at
 * MUSHAF_MEASURE_SIZE with the exact same font the app registers. This replaces the old
 * off-screen `onLayout` measurement tree, which lived inside the clipped FlatList: when a token
 * never laid out, its width was missing, the whole page fit was abandoned and the words fell back
 * to the maximum font size — clipping the first and last words. A baked table is synchronous,
 * deterministic and cannot be clipped away.
 *
 * Native shaping (CoreText on iOS, HarfBuzz on Android) can differ slightly from the PIL/raqm
 * generator, so a small set of anchor strings is measured on-device once and a per-face scale is
 * applied. Until that calibration reports, the raw table is used.
 *
 * `getWidthCalibrationVersion` also moves when a table finishes loading, so MushafLines re-fits.
 */

// Each ~1 MB table is an asset outside the JS bundle, read from disk when its face is first drawn
// (or earlier, by preloadMushafWidths). Until it arrives, widths are approximated; on arrival the
// listeners below re-run, so the page fit is redone with the real widths.
const loaded: Record<string, WidthTable> = {};
const loading = new Set<string>();

function load(family: string): void {
  if (family in loaded || loading.has(family) || !hasWidthTable(family)) return;
  const now = readWidthTableSync(family);
  if (now) {
    loaded[family] = now;
    return;
  }
  loading.add(family);
  readWidthTable(family)
    .then((widths) => {
      loaded[family] = widths;
      notify();
    })
    // An unreadable asset leaves the approximation in place; the next draw tries again.
    .catch(() => undefined)
    .finally(() => loading.delete(family));
}

/** The baked table for `family`, or undefined while it is still being read. */
function table(family: string): WidthTable | undefined {
  load(family);
  return loaded[family];
}

/** Starts reading `family`'s table now, so it is in memory before a page in that face is drawn. */
export function preloadMushafWidths(family: string): void {
  load(family);
}

const scales: Record<string, number> = {};
const listeners = new Set<() => void>();
let version = 0;

function notify() {
  version += 1;
  listeners.forEach((listener) => listener());
}

export function subscribeWidthCalibration(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getWidthCalibrationVersion(): number {
  return version;
}

export function nativeScale(family: string): number {
  return scales[family] ?? 1;
}

/** Advance width of `text` at MUSHAF_MEASURE_SIZE in `family`. */
export function mushafWidth(family: string, text: string): number {
  const baked = table(family)?.[text];
  if (baked !== undefined && baked > 0) return baked * nativeScale(family);
  // Data drift / an unseen string must never abandon the page fit. Approximate so the line still
  // renders (a few pt off on one word is invisible; a blank page is not).
  return text.length * MUSHAF_MEASURE_SIZE * 0.55;
}

/** A spread of strings (including digit medallions) used to calibrate native vs baked shaping. */
export function calibrationAnchors(family: string): string[] {
  const keys = Object.keys(table(family) ?? {});
  if (keys.length <= 12) return keys;
  const head = keys.slice(0, 8);
  const tail = keys.slice(-4);
  return [...head, ...tail];
}

/**
 * Feed native onLayout widths for the anchor strings. The median ratio (native / baked) becomes
 * this face's scale, so one odd measurement can't skew it. Ignored unless most anchors report.
 */
export function calibrateFamily(family: string, samples: { text: string; width: number }[]): void {
  const widths = table(family);
  if (!widths) return;
  const ratios = samples
    .map((sample) => {
      const baked = widths[sample.text];
      return baked && sample.width > 0 ? sample.width / baked : null;
    })
    .filter((ratio): ratio is number => ratio !== null && ratio > 0.5 && ratio < 2)
    .sort((a, b) => a - b);
  if (ratios.length < 3) return;
  const median = Math.round(ratios[Math.floor(ratios.length / 2)] * 1000) / 1000;
  if (median === nativeScale(family)) return;
  scales[family] = median;
  notify();
}
