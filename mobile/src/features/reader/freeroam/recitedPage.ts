import { pageForLocation, type MushafEdition } from '../mushafEditions';

/** The page the ayah starts on in this print, or 0 when there is no ayah. */
export function startPageOf(edition: MushafEdition, verseKey: string | null): number {
  if (!verseKey) return 0;
  const [chapter, verse] = verseKey.split(':').map(Number);
  return chapter && verse ? pageForLocation(edition, chapter, verse) : 0;
}

/**
 * The Recited ayah as one page of the scroll should see it: the page it starts on and the next
 * (an ayah can run over) get it; every other page gets null, so its props stay the same and it
 * does not re-render each time the recitation moves on.
 */
export function recitedForPage(page: number, recitedPage: number, verseKey: string | null): string | null {
  return recitedPage > 0 && (page === recitedPage || page === recitedPage + 1) ? verseKey : null;
}
