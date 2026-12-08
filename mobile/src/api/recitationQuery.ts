import { api } from './client';
import { parseAyahAudio, parseChapterAudio, parsePagination } from './parse';
import type { AyahAudio, ReciterId, ReciterKind, ReciterSource } from './types';

type Json = Record<string, unknown>;

/** The longest surah is 286 ayat, 6 pages of 50; a larger total is not trusted. */
const MAX_PAGES = 10;

export const recitationQuery = (
  reciterId: ReciterId,
  chapter: number,
  kind: ReciterKind = 'ayah',
  source: ReciterSource = 'qf',
) => {
  if (source === 'mp3quran') {
    return {
      queryKey: ['chapter-recitation', source, String(reciterId), chapter],
      staleTime: Infinity,
      queryFn: async ({ signal }: { signal?: AbortSignal }): Promise<AyahAudio[]> =>
        parseChapterAudio(await api(`/v1/content/mp3quran/reciters/${encodeURIComponent(String(reciterId))}/chapters/${chapter}`, { signal })),
    };
  }
  if (source === 'alquranCloud') {
    return {
      queryKey: ['recitation', source, String(reciterId), chapter],
      staleTime: Infinity,
      queryFn: async ({ signal }: { signal?: AbortSignal }): Promise<AyahAudio[]> => {
        const body = (await api(
          `/v1/content/alquran-cloud/reciters/${encodeURIComponent(String(reciterId))}/chapters/${chapter}`,
          { signal },
        )) as Json | null;
        return (Array.isArray(body?.audio_files) ? body.audio_files : []).map(parseAyahAudio);
      },
    };
  }
  if (kind === 'chapter') {
    return {
      queryKey: ['chapter-recitation', reciterId, chapter],
      staleTime: Infinity,
      queryFn: async ({ signal }: { signal?: AbortSignal }): Promise<AyahAudio[]> =>
        parseChapterAudio(
          await api(`/v1/content/chapter-reciters/${reciterId}/chapters/${chapter}`, { signal }),
        ),
    };
  }
  return {
    queryKey: ['recitation', reciterId, chapter],
    staleTime: Infinity,
    queryFn: async ({ signal }: { signal?: AbortSignal }): Promise<AyahAudio[]> => {
      const fetchPage = (page: number): Promise<unknown> =>
        api(`/v1/content/recitations/${reciterId}/chapters/${chapter}?page=${page}&per_page=50`, { signal });
      const filesOf = (body: unknown): AyahAudio[] =>
        (Array.isArray((body as Json | null)?.audio_files) ? ((body as Json).audio_files as unknown[]) : []).map(
          parseAyahAudio,
        );

      const first = await fetchPage(1);
      const files = filesOf(first);
      const pagination = (first as Json | null)?.pagination as Json | null | undefined;
      const total = Number(pagination?.total_pages);
      if (Number.isInteger(total) && total > 1 && total <= MAX_PAGES) {
        // Page 1 says how many pages there are: the rest are asked for together, kept in order.
        const rest = await Promise.all(Array.from({ length: total - 1 }, (_, i) => fetchPage(i + 2)));
        for (const body of rest) files.push(...filesOf(body));
        return files;
      }
      // No usable total: follow next_page one page at a time, as before.
      let page = 1;
      let next = parsePagination(pagination).nextPage;
      while (next !== null && next > page) {
        page = next;
        const body = await fetchPage(page);
        files.push(...filesOf(body));
        next = parsePagination((body as Json | null)?.pagination).nextPage;
      }
      return files;
    },
  };
};
