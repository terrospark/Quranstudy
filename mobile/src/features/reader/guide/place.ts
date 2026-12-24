/** A box on screen, in the guide's own coordinates (its top-left corner is 0,0). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** The lit window around a control, and how round its corners are. */
export interface Hole extends Rect {
  radius: number;
}

export interface Placement {
  top: number;
  left: number;
  /** Where the card sits against the hole; `center` when there is nothing to point at. */
  side: 'above' | 'below' | 'center';
}

/** Room between the card and the hole, wide enough for the card's pointer. */
export const CARD_GAP = 16;
/** The card keeps this far from the screen's edges and safe areas. */
export const EDGE = 12;
/** The lit window stands this far out from the control it frames. */
export const HOLE_PAD = 6;

const clamp = (value: number, min: number, max: number) => (max < min ? min : Math.min(Math.max(value, min), max));

/**
 * The lit window for a measured control: padded, rounded (a circle for a round button), and kept
 * inside the guide. Null when the control is not on screen, so the guide shows the card on its own.
 */
export function holeFor(target: Rect | null, frame: Size): Hole | null {
  if (!target || target.width <= 0 || target.height <= 0) return null;
  const x = Math.max(target.x - HOLE_PAD, 0);
  const y = Math.max(target.y - HOLE_PAD, 0);
  const right = Math.min(target.x + target.width + HOLE_PAD, frame.width);
  const bottom = Math.min(target.y + target.height + HOLE_PAD, frame.height);
  const width = right - x;
  const height = bottom - y;
  // Mostly off screen, or cut to a sliver: there is nothing a Learner could see to point at.
  if (width < 24 || height < 24) return null;
  const round = Math.abs(width - height) <= 8;
  return { x, y, width, height, radius: round ? Math.min(width, height) / 2 : Math.min(18, height / 2) };
}

/**
 * Where the card goes: below the hole when the hole is in the top half of the screen and there is
 * room, above it otherwise, so it never covers what it points at. With no hole it is centred.
 * When neither side has room (a hole taller than the screen allows), the card takes the roomier
 * side and `trimHole` should have been used first so this cannot happen.
 */
export function placeCard(hole: Hole | null, card: Size, frame: Size, insets: { top: number; bottom: number }): Placement {
  const minTop = insets.top + EDGE;
  const maxTop = frame.height - insets.bottom - EDGE - card.height;
  if (!hole) {
    const left = clamp((frame.width - card.width) / 2, EDGE, frame.width - EDGE - card.width);
    return { top: clamp((frame.height - card.height) / 2, minTop, maxTop), left, side: 'center' };
  }
  const centreX = hole.x + hole.width / 2;
  const left = clamp(centreX - card.width / 2, EDGE, frame.width - EDGE - card.width);
  const belowTop = hole.y + hole.height + CARD_GAP;
  const aboveTop = hole.y - CARD_GAP - card.height;
  const fitsBelow = belowTop <= maxTop;
  const fitsAbove = aboveTop >= minTop;
  const upperHalf = hole.y + hole.height / 2 < frame.height / 2;
  if (fitsBelow && (upperHalf || !fitsAbove)) return { top: belowTop, left, side: 'below' };
  if (fitsAbove) return { top: aboveTop, left, side: 'above' };
  const roomBelow = maxTop - belowTop;
  const roomAbove = aboveTop - minTop;
  return roomBelow >= roomAbove ? { top: clamp(belowTop, minTop, maxTop), left, side: 'below' } : { top: clamp(aboveTop, minTop, maxTop), left, side: 'above' };
}

/**
 * Shortens a hole that leaves no room for the card above or below it, keeping its top edge, so the
 * card always has a clear place beside it.
 */
export function trimHole(hole: Hole | null, card: Size, frame: Size, insets: { top: number; bottom: number }): Hole | null {
  if (!hole) return null;
  const minTop = insets.top + EDGE;
  const maxBottom = frame.height - insets.bottom - EDGE;
  const need = card.height + CARD_GAP;
  if (hole.y + hole.height + need <= maxBottom || hole.y - need >= minTop) return hole;
  // Keep the top of the hole and leave the card the room below it.
  const height = Math.max(maxBottom - need - hole.y, 0);
  if (height >= 24) return { ...hole, height, radius: Math.min(hole.radius, height / 2) };
  // The top of the hole is too low for that: keep its bottom edge and leave the room above.
  const top = minTop + need;
  const bottom = hole.y + hole.height;
  const height2 = bottom - top;
  return height2 >= 24 ? { ...hole, y: top, height: height2, radius: Math.min(hole.radius, height2 / 2) } : null;
}

/**
 * The band of the page the "tap an ayah" tips light up: a few lines across the reading area, a little
 * way down between the header and the dock. `controls` are the measured header and dock controls;
 * those above the middle push the band down, those below it (and in its columns) hold it up. A side
 * rail beside the band does not.
 */
export function pageBand(frame: Size, insets: { top: number; bottom: number }, controls: readonly (Rect | null | undefined)[]): Hole {
  const width = Math.round(Math.min(frame.width - 24, 640));
  const x = Math.round((frame.width - width) / 2);
  const middle = frame.height / 2;
  let above = insets.top + 56;
  let below = frame.height - insets.bottom - 96;
  for (const rect of controls) {
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;
    // Only what stands in the band's columns: a side rail beside the page leaves it be.
    if (!(rect.x < x + width && x < rect.x + rect.width)) continue;
    const centre = rect.y + rect.height / 2;
    if (centre < middle) above = Math.max(above, rect.y + rect.height);
    else below = Math.min(below, rect.y);
  }
  const top = above + 12;
  const span = Math.max(below - 12 - top, 80);
  const height = Math.round(Math.min(132, Math.max(72, span * 0.3)));
  const y = Math.round(top + Math.min(span * 0.18, Math.max(span - height, 0)));
  return { x, y, width, height, radius: 18 };
}

/** True when two boxes share any area. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
