import { MADANI_EDITION, type MushafEdition } from '../features/reader/mushafEditions';
import { api } from './client';
import { parseVersePage } from './parse';
import type { Verse } from './types';

export interface PageAnswer {
  verses: Verse[];
  /** The server answered from its Content Sync copy, the only source a lasting offline copy may be built from. */
  synced: boolean;
}

/** Every ayah of one printed page, from the API. The reader and the saved copy both come through here. */
export async function fetchPage(
  pageNumber: number,
  translationId: number,
  edition: MushafEdition = MADANI_EDITION,
  signal?: AbortSignal,
): Promise<PageAnswer> {
  const mushafParam = edition.apiMushaf === null ? '' : `&mushaf=${edition.apiMushaf}`;
  const madaniLines = edition.apiMushaf === null;
  const verses: Verse[] = [];
  let synced = true;
  let page: number | null = 1;
  while (page !== null) {
    const answer = await api<{ synced?: unknown } | null>(
      `/v1/content/pages/${pageNumber}/verses?language=en&translations=${translationId}${mushafParam}&page=${page}&per_page=50`,
      { signal },
    );
    synced &&= answer?.synced === true;
    const result = parseVersePage(answer, madaniLines);
    verses.push(...result.verses);
    const next: number | null = result.pagination.nextPage;
    page = next !== null && next > page ? next : null;
  }
  return { verses, synced };
}

export const fetchPageVerses = async (...page: Parameters<typeof fetchPage>): Promise<Verse[]> => (await fetchPage(...page)).verses;
