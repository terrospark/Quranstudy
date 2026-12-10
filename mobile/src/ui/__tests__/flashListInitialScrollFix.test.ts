/**
 * Mushaf Scroll landed in "the middle of a random surah" (FlashList initialScrollIndex bug), and
 * src/ui/flashListInitialScrollFix.ts fixes it. The bug tests run first, before the fix is loaded.
 *
 * Drives FlashList 2.3.2's real RecyclerViewManager (the dist JS Metro bundles) through the calls
 * RecyclerView.tsx makes on mount with initialScrollIndex, measuring each rendered page at a fixed
 * height, then asks: which RENDERED page sits under the header once the initial scroll lands?
 * jest has no native layout, so heights are supplied here; all layout maths is FlashList's own.
 *
 * Mount sequence mirrored (node_modules/@shopify/flash-list/src/recyclerview):
 *  - RecyclerView.tsx:166-196  updateLayoutParams(window, firstItemOffset = paddingTop)
 *  - RecyclerView.tsx:203-245  modifyChildrenLayout(measured rendered items) until it stops asking to re-render
 *  - hooks/useRecyclerViewController.tsx:575-620  applyInitialScrollIndex: scrollTo(getLayout(i).y + viewOffset + firstItemOffset)
 *  - RecyclerView.tsx:262-300  onScroll -> updateScrollOffset(contentOffset)
 */
import { RecyclerViewManager } from '@shopify/flash-list/dist/recyclerview/RecyclerViewManager';

const PAGES = 604;
const WINDOW = { width: 390, height: 844 };
const HEADER = 150; // contentContainerStyle paddingTop = headerHeight, and viewOffset = -headerHeight
// FreeroamPage at zoom 1: block = width * FIXED_PAGE_ASPECT (1.5) = 585, PageDivider = 14+26+14 = 54.
const PAGE_H = 639;

type Manager = any; // internal class, untyped on purpose

const rendered = (m: Manager): number[] =>
  [...m.getRenderStack().values()].map((v: { index: number }) => v.index).sort((a: number, b: number) => a - b);

function land(start: number, heightOf: (index: number) => number) {
  const m: Manager = new RecyclerViewManager<number>({
    data: Array.from({ length: PAGES }, (_, i) => i + 1),
    renderItem: () => null,
    keyExtractor: String,
    initialScrollIndex: start,
    drawDistance: 1200,
  } as never);
  m.updateLayoutParams(WINDOW, HEADER);
  let scroll = 0;
  let rerender = m.modifyChildrenLayout([], PAGES);
  for (let pass = 1; pass < 60; pass += 1) {
    if (!rerender) {
      if (m.getIsFirstLayoutComplete() && !m.isInitialScrollComplete) {
        const offset = m.getLayout(start).y - HEADER + HEADER;
        const max = Math.max(0, m.getChildContainerDimensions().height + HEADER - WINDOW.height);
        scroll = Math.min(offset, max);
        if (pass > 6) m.isInitialScrollComplete = true; // the 100ms timer
      }
      if (pass > 4) m.isFirstPaintOnUiComplete = true; // useOnLoad's rAF
      const engaged = m.updateScrollOffset(scroll);
      if (!engaged && m.isInitialScrollComplete && m.isFirstPaintOnUiComplete) break;
    }
    rerender = m.modifyChildrenLayout(
      rendered(m).map((index) => ({ index, dimensions: { width: WINDOW.width, height: heightOf(index) } })),
      PAGES,
    );
  }
  // The line just under the header, in item coordinates, is `scroll` (offset - firstItemOffset + header).
  const line = scroll;
  const shown = rendered(m).find((index) => {
    const layout = m.tryGetLayout(index);
    return layout.y <= line && line < layout.y + layout.height;
  });
  return { shown: shown ?? -1, startY: m.tryGetLayout(start).y, nextY: m.tryGetLayout(Math.min(PAGES - 1, start + 1)).y };
}

describe('FlashList initialScrollIndex in Mushaf Scroll (604 pages)', () => {
  it('without the fix, Al-Kahf (page 293, index 292) shows a page near 490 instead', () => {
    const result = land(292, () => PAGE_H);
    // The start page's own y is right (292 * 639)...
    expect(result.startY).toBe(292 * PAGE_H);
    // ...but the page after it was left where the 200pt estimate put it, far above.
    expect(result.nextY).toBeLessThan(result.startY);
    // The page rendered under the header is not page 293.
    expect(result.shown).not.toBe(292);
    expect(result.shown + 1).toBeGreaterThan(480);
  });

  it('without the fix, many surah-start pages land on the wrong page', () => {
    const wrong: string[] = [];
    for (const start of [1, 2, 49, 76, 105, 127, 150, 176, 186, 207, 220, 234, 254, 261, 281, 292, 304, 321, 341, 349, 365, 376, 384, 396, 410, 439, 449, 561, 581, 601, 603]) {
      const { shown } = land(start, () => PAGE_H);
      if (shown !== start) wrong.push(`p${start + 1}->p${shown + 1}`);
    }
    expect(wrong.length).toBeGreaterThan(5);
  });

  it('the fix installs on this FlashList version', () => {
    // Loaded here, after the bug tests above ran on the unfixed FlashList.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { flashListInitialScrollFixInstalled } = require('../flashListInitialScrollFix');
    expect(flashListInitialScrollFixInstalled).toBe(true);
  });

  it('with the fix, every start page lands under the header', () => {
    const wrong: string[] = [];
    // The last page cannot be scrolled to the top of the screen (the list ends), so it is left out.
    for (let start = 0; start < PAGES - 1; start += 1) {
      const { shown } = land(start, () => PAGE_H);
      if (start > 0 && shown !== start) wrong.push(`p${start + 1}->p${shown + 1}`);
    }
    expect(wrong).toEqual([]);
  });

  it('with the fix and varying page heights (zoomed/reflowed), still lands on the start page', () => {
    const heightOf = (index: number) => 500 + ((index * 37) % 400);
    const wrong: string[] = [];
    for (let start = 1; start < PAGES; start += 7) {
      const { shown } = land(start, heightOf);
      if (shown !== start) wrong.push(`p${start + 1}->p${shown + 1}`);
    }
    expect(wrong).toEqual([]);
  });
});
