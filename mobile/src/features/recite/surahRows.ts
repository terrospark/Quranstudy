import type { AyahProgress } from '../../api/hifz';
import type { Chapter } from '../../api/types';

export interface SurahRow {
  id: number;
  name: string;
  translated: string;
  verses: number;
  /** Ayat of this surah marked Learning or Memorized. */
  known: number;
}

export interface SurahRows {
  /** Surahs with at least one ayah the learner knows, in mushaf order. */
  known: SurahRow[];
  /** Every other surah, in mushaf order. */
  rest: SurahRow[];
}

/** Lower case, without diacritics, apostrophes or hyphens: "Al-Mulk" and "al mulk" both become "almulk". */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s'’`\-]/g, '');

/** True when the query names this surah by its number, its name, or its meaning. */
export function surahMatches(c: Pick<Chapter, 'id' | 'nameSimple' | 'translatedName'>, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  if (/^\d+$/.test(q)) return String(c.id).startsWith(q);
  const f = fold(q);
  return fold(c.nameSimple).includes(f) || fold(c.translatedName).includes(f);
}

/**
 * The surah list for choosing what to recite: the surahs the learner knows first, so the ones worth
 * reciting are at the top, then the rest. A query narrows both.
 */
export function surahRows(chapters: readonly Chapter[], progress: readonly AyahProgress[], query: string): SurahRows {
  const knownBy = new Map<number, number>();
  for (const a of progress) if (a.status !== 'new') knownBy.set(a.chapter, (knownBy.get(a.chapter) ?? 0) + 1);
  const rows: SurahRows = { known: [], rest: [] };
  for (const c of chapters) {
    if (!surahMatches(c, query)) continue;
    const row: SurahRow = {
      id: c.id,
      name: c.nameSimple,
      translated: c.translatedName,
      verses: c.versesCount,
      known: Math.min(knownBy.get(c.id) ?? 0, c.versesCount),
    };
    (row.known > 0 ? rows.known : rows.rest).push(row);
  }
  return rows;
}
