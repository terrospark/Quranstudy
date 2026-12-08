/**
 * Freeroam zoom, in one place so the numbers are easy to tune. Estimated from the Quran Majeed
 * recording; adjust after checking on a device.
 */
export const ZOOM = {
  /** Smallest zoom: printed pages shrunk so about five fit on a screen, each with its number between. */
  min: 0.3,
  /** Largest zoom: one or two words to a line. */
  max: 4,
  /** Where a double-tap from the fixed page lands. */
  doubleTap: 1.55,
  /** Below this the printed page shows instead of reflowed lines; below 1 it is shrunk into the overview. */
  fixedPageBelow: 1.08,
  /** A pinch that ends this close to 1 settles on exactly 1, the full-width 15-line page. */
  snapBand: 0.06,
  /** How long the "15-lines" label stays up after settling on the fixed page. */
  labelMs: 900,
  /** How far past either end of the zoom range a pinch can stretch before it resists completely. */
  overshoot: 0.14,
  undershoot: 0.05,
  /** How long the zoom readout stays up after the fingers lift. */
  hudLingerMs: 650,
  /** How dim the old text gets while a pinch is under way (Majeed's ghost), and how fast the new text comes in. */
  ghostOpacity: 0.35,
  ghostFadeInMs: 220,
} as const;

export function clampZoom(zoom: number): number {
  'worklet';
  return Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));
}

export function snapZoom(zoom: number): number {
  'worklet';
  return Math.abs(zoom - 1) < ZOOM.snapBand ? 1 : zoom;
}

/** Landing zooms are whole twentieths: 5% steps. */
const ZOOM_STEPS = 20;

/**
 * The zoom a pinch lands on: clamped, then rounded to a step of 5% and snapped to the full-width
 * page. Landing on steps keeps the sizes few, so a page's line breaks at a size can be reused.
 */
export function landingZoom(raw: number): number {
  'worklet';
  return snapZoom(Math.round(clampZoom(raw) * ZOOM_STEPS) / ZOOM_STEPS);
}

export function isFixedPage(zoom: number): boolean {
  'worklet';
  return zoom < ZOOM.fixedPageBelow;
}

/** Zoomed out past the full-width page: printed pages shrunk so several fit on a screen. */
export function isOverview(zoom: number): boolean {
  'worklet';
  return zoom < 1;
}

/**
 * How tall a printed page is set at this zoom: its full height at 1, shorter in the overview. The
 * page keeps the screen's width, as Majeed's does, so its lines get smaller as they get shorter.
 */
export function printedPageHeight(zoom: number, fullHeight: number): number {
  return Math.round(fullHeight * Math.min(1, Math.max(ZOOM.min, zoom)));
}

/** The font size reflowed lines are set at. */
export function reflowFontSize(zoom: number, baseFont: number): number {
  return baseFont * zoom;
}

/**
 * Resistance past either end of the zoom range: the page keeps stretching but ever more reluctantly,
 * like a scroll view's rubber band, and springs back when the fingers lift.
 */
export function rubberBand(raw: number): number {
  'worklet';
  if (raw > ZOOM.max) return ZOOM.max + ZOOM.overshoot * (1 - Math.exp(-(raw - ZOOM.max) * 3));
  if (raw < ZOOM.min) return ZOOM.min - ZOOM.undershoot * (1 - Math.exp(-(ZOOM.min - raw) * 6));
  return raw;
}

/** What the zoom readout says: the page type at the full-width page, a percentage otherwise. */
export function hudText(zoom: number, gridLines: number): string {
  'worklet';
  return isFixedPage(zoom) && !isOverview(zoom) ? `${gridLines}-lines` : `${Math.round(zoom * 100)}%`;
}
