import type { ReaderSurface } from './readerSettings';

/**
 * Whether swiping from the screen edge goes back out of the reader. The paged Mushaf turns its
 * pages with horizontal swipes, and the next page lies in the same direction as back, so it keeps
 * Back/Close only. Study and the scrolling Mushaf move up and down, so the swipe is free.
 */
export function readerSwipeBack(surface: ReaderSurface): boolean {
  return surface !== 'pages';
}
