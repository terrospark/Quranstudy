/**
 * Freeroam zoom, in one place so the numbers are easy to tune. Estimated from the Quran Majeed
 * recording; adjust after checking on a device.
 */
export const ZOOM = {
  /** Smallest zoom: the fixed 15-line Mushaf page. */
  min: 1,
  max: 2.6,
  /** Where a double-tap from the fixed page lands. */
  doubleTap: 1.55,
  /** Below this the fixed 15-line page shows instead of reflowed lines. */
  fixedPageBelow: 1.08,
  /** A pinch that ends this close to 1 settles on exactly 1. */
  snapBand: 0.06,
  /** How long the "15-lines" label stays up after settling on the fixed page. */
  labelMs: 900,
} as const;

export function clampZoom(zoom: number): number {
  return Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));
}

export function snapZoom(zoom: number): number {
  return Math.abs(zoom - 1) < ZOOM.snapBand ? 1 : zoom;
}

export function isFixedPage(zoom: number): boolean {
  return zoom < ZOOM.fixedPageBelow;
}

/** The font size reflowed lines are set at. */
export function reflowFontSize(zoom: number, baseFont: number): number {
  return baseFont * zoom;
}
