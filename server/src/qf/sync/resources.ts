/**
 * What the server keeps a copy of, and how the copy is cut up.
 *
 * Quran Foundation sends each resource as one long list of rows. The rows are kept in blocks of 50
 * ayat, each block compressed, so that opening a page reads one or two small blocks instead of a
 * whole resource, and the copy takes tens of megabytes instead of half a million database rows.
 *
 * Only the fields the app reads are kept, and every kept value is stored exactly as it arrived.
 */

export type Row = Record<string, unknown>;

export interface ResourceRef {
  group: string;
  id: number;
}

/** `mushafs:7`, the form Quran Foundation's `resources` filter uses for one resource. */
export const refName = (ref: ResourceRef): string => `${ref.group}:${ref.id}`;

/** 1 is the Madani print (its words are the page font's glyphs), 4 holds the Uthmani word text, 7 the 16-line IndoPak print. */
export const MUSHAF_IDS = [1, 4, 7] as const;
/** The translations a Learner can choose in the reader. */
export const TRANSLATION_IDS = [19, 20, 22, 84, 85, 115, 203] as const;
export const WORD_MEANINGS_ID = 59;
export const WORD_SOUNDS_ID = 60;

export const SYNCED: readonly ResourceRef[] = [
  { group: 'quran_core', id: 1 },
  ...MUSHAF_IDS.map((id) => ({ group: 'mushafs', id })),
  ...TRANSLATION_IDS.map((id) => ({ group: 'translations', id })),
  { group: 'word_by_word_translations', id: WORD_MEANINGS_ID },
  { group: 'word_by_word_transliterations', id: WORD_SOUNDS_ID },
];

/** `mushafs:1,4,7;quran_core:1`: ids of one group share an entry, or the request is refused. */
export function resourcesFilter(refs: readonly ResourceRef[]): string {
  const ids = new Map<string, number[]>();
  for (const { group, id } of refs) ids.set(group, [...(ids.get(group) ?? []), id]);
  return [...ids.entries()]
    .map(([group, list]) => `${group}:${[...list].sort((a, b) => a - b).join(',')}`)
    .sort()
    .join(';');
}

/** Rows with no record type of their own (translations and word lists) are filed under this one. */
export const PLAIN = 'row';

const KEPT: Record<string, Record<string, readonly string[]>> = {
  quran_core: {
    verse: [
      'id',
      'chapter_id',
      'verse_number',
      'verse_key',
      'text_uthmani',
      'juz_number',
      'hizb_number',
      'rub_el_hizb_number',
      'ruku_number',
      'manzil_number',
      'sajdah_number',
    ],
    word: [
      'id',
      'verse_id',
      'verse_key',
      'position',
      'location',
      'char_type_name',
      'text_indopak',
      'text_uthmani_tajweed',
      'text_imlaei',
    ],
  },
  mushafs: {
    mushaf_page: ['id', 'page_number', 'first_verse_id', 'last_verse_id'],
    mushaf_word: ['id', 'word_id', 'verse_id', 'text', 'page_number', 'line_number'],
  },
  translations: { [PLAIN]: ['id', 'verse_id', 'resource_id', 'language_name', 'text'] },
  word_by_word_translations: {
    [PLAIN]: ['id', 'word_id', 'verse_key', 'language_name', 'text', 'priority'],
  },
  word_by_word_transliterations: {
    [PLAIN]: ['id', 'word_id', 'verse_key', 'language_name', 'text'],
  },
};

/** What kind of row this is; groups with a single kind of row do not always name it. */
export const rowType = (group: string, recordType: unknown): string =>
  KEPT[group]?.[PLAIN] || typeof recordType !== 'string' ? PLAIN : recordType;

/** The kept fields of a row, or null when the app does not use rows of this kind. */
export function keptRow(group: string, recordType: string, row: Row): Row | null {
  const fields = KEPT[group]?.[recordType];
  return fields ? Object.fromEntries(fields.map((f) => [f, row[f] ?? null])) : null;
}

export const BLOCK_VERSES = 50;
/** Rows that belong to no ayah (the list of a Mushaf's pages) sit in a block of their own. */
export const INDEX_BLOCK = 0;

// prettier-ignore
const VERSES_IN_SURAH = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77,
  227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55,
  78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36,
  25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];
const BEFORE_SURAH: number[] = [];
VERSES_IN_SURAH.reduce((sum, n) => (BEFORE_SURAH.push(sum), sum + n), 0);

export const versesInSurah = (chapter: number): number => VERSES_IN_SURAH[chapter - 1] ?? 0;

/** Quran Foundation numbers the ayat 1 to 6236 in Mushaf order; null for a key that is no ayah. */
export function verseIdOf(key: unknown): number | null {
  const m = typeof key === 'string' ? /^(\d{1,3}):(\d{1,3})$/.exec(key) : null;
  if (!m) return null;
  const chapter = Number(m[1]);
  const verse = Number(m[2]);
  if (verse < 1 || verse > versesInSurah(chapter)) return null;
  return BEFORE_SURAH[chapter - 1]! + verse;
}

export const blockOfVerse = (verseId: number): number =>
  Math.floor((verseId - 1) / BLOCK_VERSES) + 1;

/** The block a row is filed in, or null when it belongs to no ayah the app could show it on. */
export function blockOfRow(recordType: string, row: Row): number | null {
  if (recordType === 'mushaf_page') return INDEX_BLOCK;
  const id =
    recordType === 'verse'
      ? row.id
      : typeof row.verse_id === 'number'
        ? row.verse_id
        : verseIdOf(row.verse_key);
  return typeof id === 'number' && id >= 1 ? blockOfVerse(id) : null;
}

/** One block: its rows by record type. */
export type Block = Record<string, Row[]>;

/** Files a resource's rows into blocks, keeping the order they came in. */
export function toBlocks(group: string, rows: readonly Row[]): Map<number, Block> {
  const blocks = new Map<number, Block>();
  for (const row of rows) {
    const type = rowType(group, row.record_type);
    const kept = keptRow(group, type, row);
    const at = kept && blockOfRow(type, kept);
    if (!kept || at === null) continue;
    let block = blocks.get(at);
    if (!block) blocks.set(at, (block = {}));
    (block[type] ??= []).push(kept);
  }
  return blocks;
}
