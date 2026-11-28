import type { Reciter, ReciterSource } from '../../api/types';

/** Where a reciter's audio comes from; the picker groups by this and credits each source once. */
export const RECITER_SOURCES: readonly ReciterSource[] = ['qf', 'alquranCloud', 'mp3quran'];

export interface ReciterGroup {
  source: ReciterSource;
  reciters: Reciter[];
}

/** Lower-case, with Arabic vowel marks, tatweel and Latin accents dropped, so "Shuraim" and "شُرَيم" both match. */
export function foldForSearch(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/['’`-]/g, '')
    .toLowerCase();
}

/** The reciters matching every word of `query` (in the name or style), grouped by source in a fixed order. */
export function groupReciters(reciters: readonly Reciter[], query: string): ReciterGroup[] {
  const words = foldForSearch(query).split(/\s+/).filter(Boolean);
  const matches = (r: Reciter) => {
    const haystack = foldForSearch(`${r.name} ${r.style ?? ''}`);
    return words.every((w) => haystack.includes(w));
  };
  return RECITER_SOURCES.flatMap((source) => {
    const list = reciters.filter((r) => r.source === source && matches(r));
    return list.length > 0 ? [{ source, reciters: list }] : [];
  });
}

/** The pick shown above the list, so the current reciter is never lost in a long catalog. */
export function currentReciter(
  reciters: readonly Reciter[],
  id: Reciter['id'],
  kind: Reciter['kind'],
  source: ReciterSource,
): Reciter | null {
  return reciters.find((r) => r.id === id && r.kind === kind && r.source === source) ?? null;
}

/** The second line of a reciter's row: its style and, for whole-surah audio, where it comes from. */
export function reciterDetail(r: Reciter, labels: { alQuranCloud: string; mp3Quran: string; fullSurah: string }): string | null {
  if (r.source === 'alquranCloud') return [r.style, labels.alQuranCloud].filter(Boolean).join(' · ');
  if (r.source === 'mp3quran') return [r.style, labels.mp3Quran].filter(Boolean).join(' · ');
  if (r.kind === 'chapter') return [r.style, labels.fullSurah].filter(Boolean).join(' · ');
  return r.style;
}
