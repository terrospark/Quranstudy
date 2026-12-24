import { MADANI_EDITION, type MushafEdition } from '../features/reader/mushafEditions';
import { api } from './client';
import { parseVersePage } from './parse';
import type { Verse } from './types';

/** Every ayah of one printed page, from the API. The reader and the saved copy both come through here. */
export async function fetchPageVerses(
  pageNumber: number,
  translationId: number,
  edition: MushafEdition = MADANI_EDITION,
  signal?: AbortSignal,
): Promise<Verse[]> {
  const mushafParam = edition.apiMushaf === null ? '' : `&mushaf=${edition.apiMushaf}`;
  const madaniLines = edition.apiMushaf === null;
  const verses: Verse[] = [];
  let page: number | null = 1;
  while (page !== null) {
    const result = parseVersePage(
      await api(
        `/v1/content/pages/${pageNumber}/verses?language=en&translations=${translationId}${mushafParam}&page=${page}&per_page=50`,
        { signal },
      ),
      madaniLines,
    );
    verses.push(...result.verses);
    const next: number | null = result.pagination.nextPage;
    page = next !== null && next > page ? next : null;
  }
  return verses;
}
