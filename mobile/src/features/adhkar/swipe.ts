/** The distance (fraction of the screen's width) or speed (points a second) at which a swipe turns the page. */
export const SWIPE_FRACTION = 0.25;
export const SWIPE_VELOCITY = 600;
/** A swipe that starts this close to a screen edge is the system's (the back gesture), not the page's. */
export const EDGE_GUARD = 24;
/** How much of a finger's travel the page follows when there is no page that way. */
export const RUBBER = 0.2;

export type SwipeTurn = "next" | "previous";

/**
 * What a finished swipe does. `dx` and `vx` are the horizontal travel and speed at release (right
 * is positive). Swiping the page away from the reader turns to the next one: leftwards when the
 * language reads left to right, rightwards when it reads right to left. A slow, short drag springs
 * back (null); so does one that ends back where it came from.
 */
export function swipeDecision(
  dx: number,
  vx: number,
  width: number,
  rtl: boolean,
): SwipeTurn | null {
  "worklet";
  if (width <= 0) return null;
  const far = Math.abs(dx) >= width * SWIPE_FRACTION;
  const fast = Math.abs(vx) > SWIPE_VELOCITY && dx * vx > 0;
  if (!far && !fast) return null;
  // A drag that went far but is now being flicked back is a change of mind.
  if (far && Math.abs(vx) > SWIPE_VELOCITY && dx * vx < 0) return null;
  const towardsLeft = dx < 0;
  return towardsLeft !== rtl ? "next" : "previous";
}

/** Whether a swipe that began at `x` (of a screen `width` wide) belongs to the page and not to the screen's edge. */
export function startsInside(x: number, width: number): boolean {
  "worklet";
  return x >= EDGE_GUARD && x <= width - EDGE_GUARD;
}

/** How far the page follows a drag of `dx`: all of it where a page lies that way, a fifth where none does. */
export function followed(
  dx: number,
  rtl: boolean,
  canNext: boolean,
  canPrevious: boolean,
): number {
  "worklet";
  const turn = dx < 0 !== rtl ? canNext : canPrevious;
  return turn ? dx : dx * RUBBER;
}
