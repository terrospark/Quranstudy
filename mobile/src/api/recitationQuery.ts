import { api } from './client';
import { parseAyahAudio, parseChapterAudio, parsePagination } from './parse';
import type { AyahAudio, ReciterId, ReciterKind, ReciterSource } from './types';

type Json = Record<string, unknown>;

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
      const files: AyahAudio[] = [];
      let page: number | null = 1;
      while (page !== null) {
        const body: unknown = await api(
          `/v1/content/recitations/${reciterId}/chapters/${chapter}?page=${page}&per_page=50`,
          { signal },
        );
        files.push(
          ...(Array.isArray((body as Json | null)?.audio_files)
            ? ((body as Json).audio_files as unknown[])
            : []
          ).map(parseAyahAudio),
        );
        const next: number | null = parsePagination((body as Json | null)?.pagination).nextPage;
        page = next !== null && next > page ? next : null;
      }
      return files;
    },
  };
};
