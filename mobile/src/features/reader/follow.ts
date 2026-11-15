import type { RefObject } from 'react';

// How the text follows the recitation without the row being read ever sitting under the chrome.

/** The part of the screen the text is read in: below the header, above the bottom controls. */
export interface Band {
  top: number;
  bottom: number;
}

/** A row of words, in window coordinates. */
export interface Row {
  y: number;
  height: number;
}

/** The recited row may travel this far down the band before the text moves. */
export const COMFORT = 0.6;
/** Where the text puts the recited row when it moves: this far down the band. */
export const WORD_TARGET = 0.15;
/** A verse tile's own padding above its first row of words. */
const TILE_PADDING = 12;
const MIN_LEAD = 16;

/**
 * How far to scroll (positive: further into the text) so the recited row is comfortable to read,
 * or null to leave the text where it is. The text holds still while the row is in the upper 60%
 * of the band, then moves once to put it 15% from the top: steady page-like steps, not a nudge on
 * every word.
 */
export function wordScrollDelta(row: Row, band: Band): number | null {
  const size = band.bottom - band.top;
  if (size <= 0) return null;
  const comfort = band.top + size * COMFORT;
  if (row.y >= band.top && row.y + row.height <= comfort) return null;
  const delta = row.y - (band.top + size * WORD_TARGET);
  return Math.abs(delta) < 1 ? null : delta;
}

/** How far below the band's top an ayah starts, so its first row sits where a followed row does. */
export function ayahLead(band: Band): number {
  return Math.max(MIN_LEAD, (band.bottom - band.top) * WORD_TARGET - TILE_PADDING);
}

/**
 * Whether an ayah whose tile starts `top` points down the window already reads comfortably: its
 * first row of words is below the header and in the upper 60% of the band. When it is, a new ayah
 * leaves the text where it is instead of nudging it a few points to the reading line, so a run
 * of short ayahs reads like a page rather than a list that moves every few seconds.
 */
export function ayahInView(top: number, band: Band): boolean {
  const size = band.bottom - band.top;
  if (size <= 0) return false;
  return top >= band.top && top + TILE_PADDING < band.top + size * COMFORT;
}

/**
 * Whether an ayah tile (`top` and `height` in window coordinates) has left the band entirely, so
 * none of it is readable and its recited word cannot be measured to follow it.
 */
export function ayahOutOfBand(top: number, height: number, band: Band): boolean {
  return top + height <= band.top || top >= band.bottom;
}

let follower: ((row: Row) => void) | null = null;

/** The open reader registers what to do when the recited word moves; null when it closes. */
export function setWordFollower(next: ((row: Row) => void) | null): void {
  follower = next;
}

/** Tells the open reader where the recited row is; it may scroll to it. */
export function reportRow(row: Row): void {
  follower?.(row);
}

/** The part of a native view this needs: where it is in the window. */
export interface Measurable {
  measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
}

/** Measures the recited word on screen and tells the reader. */
export function measureAndReport(ref: RefObject<Measurable | null>): void {
  if (!follower) return;
  ref.current?.measureInWindow?.((_x, y, _w, height) => {
    // A view that is not laid out reports zeros; that is not a place to scroll to.
    if (height > 0) reportRow({ y, height });
  });
}
