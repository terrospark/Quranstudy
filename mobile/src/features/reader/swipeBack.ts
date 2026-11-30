import type { ReaderLayout } from './readerSettings';

/**
 * Whether swiping from the screen edge goes back out of the reader. The Mushaf turns its pages with
 * horizontal swipes, and the next page lies in the same direction as back, so it keeps Back/Close only.
 */
export function readerSwipeBack(layout: ReaderLayout): boolean {
  return layout !== 'mushaf';
}
