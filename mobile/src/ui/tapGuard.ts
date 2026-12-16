/**
 * Stops a burst of taps from opening the same thing more than once: two copies of a screen,
 * two share sheets, two alerts. Navigation goes through src/navigation/router.ts, which uses
 * `isRepeatTap`; share sheets and alerts use `onlyOne`.
 */

/** A second identical tap inside this window is dropped. A double tap is well under it. */
export const REPEAT_TAP_MS = 700;

// Off in jest so a test that taps the same button again, in the same file, is not dropped.
// The guard's own tests turn it on.
let enabled = process.env.NODE_ENV !== 'test';
const lastAt = new Map<string, number>();
const inFlight = new Map<string, Promise<unknown>>();

/**
 * A tap that waits on something to show (a screen push) is held: further identical taps are
 * dropped until `settleHeldTaps` says it showed, then for REPEAT_TAP_MS after. A screen that
 * takes a second to draw blocks the JS thread, so the taps queued behind it would otherwise
 * arrive after the window has run out. If nothing settles, the hold lapses after HOLD_MAX_MS.
 */
export const HOLD_MAX_MS = 3000;
const heldAt = new Map<string, number>();

/**
 * True when `key` was let through less than REPEAT_TAP_MS ago (or is still held), so the caller
 * should do nothing. Otherwise records this tap and returns false.
 */
export function isRepeatTap(key: string, now: number = Date.now(), hold = false): boolean {
  if (!enabled) return false;
  const held = heldAt.get(key);
  if (held !== undefined) {
    if (now - held < HOLD_MAX_MS) return true;
    heldAt.delete(key);
  }
  const last = lastAt.get(key);
  if (last !== undefined && now - last < REPEAT_TAP_MS) return true;
  lastAt.set(key, now);
  if (hold) heldAt.set(key, now);
  if (lastAt.size > 50) {
    for (const [k, at] of lastAt) if (now - at >= REPEAT_TAP_MS) lastAt.delete(k);
  }
  return false;
}

/** What the held taps asked for has shown: their REPEAT_TAP_MS window starts now. */
export function settleHeldTaps(now: number = Date.now()): void {
  for (const key of heldAt.keys()) lastAt.set(key, now);
  heldAt.clear();
}

/**
 * Runs `task` unless one under the same `key` is still running; then it returns undefined and
 * does nothing. `task` starts in the same call, so a share sheet still opens inside the tap.
 */
export function onlyOne<T>(key: string, task: () => T | Promise<T>): Promise<T | undefined> {
  if (enabled && inFlight.has(key)) return Promise.resolve(undefined);
  let running: Promise<T>;
  try {
    running = Promise.resolve(task());
  } catch (error) {
    return Promise.reject(error);
  }
  if (!enabled) return running;
  const settled = running.finally(() => inFlight.delete(key));
  inFlight.set(key, settled);
  return settled;
}

/** For tests: turn the guard on or off and forget earlier taps. */
export function setTapGuardForTests(on: boolean): void {
  enabled = on;
  lastAt.clear();
  heldAt.clear();
  inFlight.clear();
}
