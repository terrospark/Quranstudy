import { api } from './client';
import { parseAyahAudio, parsePagination } from './parse';
import type { AyahAudio } from './types';

type Json = Record<string, unknown>;

export const recitationQuery = (reciterId: number, chapter: number) => ({
  queryKey: ['recitation', reciterId, chapter],
  staleTime: Infinity,
  queryFn: async ({ signal }: { signal?: AbortSignal }): Promise<AyahAudio[]> => {
    const files: AyahAudio[] = [];
    let page: number | null = 1;
    while (page !== null) {
      const body: unknown = await api(
        `/v1/content/recitations/${reciterId}/chapters/${chapter}?page=${page}&per_page=50`,
        { signal },
      );
      files.push(...(Array.isArray((body as Json | null)?.audio_files) ? ((body as Json).audio_files as unknown[]) : []).map(parseAyahAudio));
      const next: number | null = parsePagination((body as Json | null)?.pagination).nextPage;
      page = next !== null && next > page ? next : null;
    }
    return files;
  },
});
