# Reader scrolling: findings and fixes

## Root causes

- **Mushaf playback updates fanned out to every mounted word.** `MushafWord` in `mobile/src/features/reader/MushafLines.tsx` subscribed individually to `usePlayer` and compared its token against the current ayah/word. FlashList mounts words beyond the viewport, so every word change notified all mounted token selectors even though only one token is active. The ordinary ayah layout already limits player subscriptions to memoized verse tiles. Moved selection to one subscription per Mushaf line, using an O(1) token lookup, and pass the active state down; only the affected line and changing word cells update.
- **Mushaf rows changed height after fitting.** Git history shows `ec1c2ab` changed row min-height and text line-height to scale with the post-measurement font fit. Since fitting occurs after `onLayout` gathers token widths, this could shrink a row after it had entered the list and move all content below it. Keep the row's base height reserved while still scaling the fitted text. Added a playback-highlight regression test; the stable row-height rule is also explicit at the layout site.
- **Heterogeneous rows shared FlashList's default type.** Reader data mixes verse tiles, Mushaf lines, and shorter page separators. In installed FlashList 2.3.2, `LayoutManager` uses per-type rolling height estimates (`mobile/node_modules/@shopify/flash-list/src/recyclerview/layout-managers/LayoutManager.ts:58,87`); without `getItemType`, all items use default type `0`. Added distinct `verse`, `mushaf-line`, and `mushaf-page` types, improving recycling and keeping estimates representative.

## Verified not to be the cause

- `ReaderScreen`'s `onViewableItemsChanged` updates a ref only. `onScroll` composes auto-follow bookkeeping and collapse handling; the latter changes React state only at the collapse/expand threshold. Chrome animations already use the native driver and are 180 ms. Tap-to-hide remains available. Kept `scrollEventThrottle={16}` and did not apply the scratchpad's draw-distance or hide-on-drag changes because the investigation found no supporting root cause.
- `mobile/src/audio/clock.ts` stores the audio pill clock separately and publishes at most every 500 ms. `mobile/src/audio/player.ts` publishes word changes only when the active word changes; translation and Bismillah phases suppress the word highlight. Neither clock ticks nor `ReaderScreen` subscriptions cause whole-list renders.
- `VerseTile`/`WordCell` are memoized, and `mobile/src/features/reader/__tests__/perf.test.tsx` already verifies two word-cell renders for a standard-layout word transition. Tafsir is fetched only after the user selects its tab.

## Tests

- Added a Mushaf playback test that moves the highlight across lines and verifies the precomputed list text is not rebuilt.
- The same test checks FlashList receives the Mushaf item type. Existing standard-layout render-budget test remains unchanged.
