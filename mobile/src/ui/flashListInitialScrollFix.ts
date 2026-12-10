import { RecyclerViewManager } from '@shopify/flash-list/dist/recyclerview/RecyclerViewManager';

/**
 * FlashList 2.x opens a list with `initialScrollIndex` at the wrong items.
 *
 * Before the first scroll it recomputes layouts only from 0 to the start item
 * (RecyclerViewManager.applyInitialScrollAdjustment, `recomputeLayouts(0, initialScrollIndex)`).
 * The items after the start keep positions from an older, smaller estimate, so the positions go
 * out of order and the binary search for "what is on screen" picks items far beyond the start.
 * In the Mushaf Scroll reader, Al-Kahf (page 293) drew page 492. Same line in 2.3.3 and upstream main.
 *
 * Recomputing the whole list first keeps the positions in order. It runs once per list mount.
 * JavaScript only, so it does not change the native fingerprint (a patches/ folder would).
 * The test in src/ui/__tests__/flashListInitialScrollFix.test.ts fails if FlashList renames
 * the method, so an upgrade cannot silently drop the fix.
 */
type Manager = {
  layoutManager?: { recomputeLayouts: (start: number, end: number) => void };
  getDataLength: () => number;
  getInitialScrollIndex: () => number | undefined;
};

const proto = RecyclerViewManager.prototype as unknown as Record<string, unknown>;
const original = proto.applyInitialScrollAdjustment as ((this: Manager) => void) | undefined;

export const flashListInitialScrollFixInstalled = typeof original === 'function';

if (typeof original === 'function' && !proto.__jariyaInitialScrollFix) {
  proto.applyInitialScrollAdjustment = function applyInitialScrollAdjustment(this: Manager) {
    const length = this.getDataLength();
    if (this.layoutManager && length > 0 && this.getInitialScrollIndex() !== undefined) {
      this.layoutManager.recomputeLayouts(0, length - 1);
    }
    original.call(this);
  };
  proto.__jariyaInitialScrollFix = true;
}
