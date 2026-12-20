/**
 * The book's 132 chapters grouped by the moment of life they belong to, so a Learner can find "what
 * do I say on a journey" without reading down a list of 132. Each chapter is on exactly one shelf
 * (a test holds that), in the book's own order within it. A shelf's name is `adhkar.shelf.<key>`.
 */
export const SHELF_KEYS = [
  'dayNight',
  'homeDress',
  'wuduMosque',
  'prayer',
  'hardship',
  'lifeDeath',
  'sky',
  'food',
  'people',
  'travel',
  'hajj',
  'remembrance',
] as const;

export type ShelfKey = (typeof SHELF_KEYS)[number];

export interface Shelf {
  key: ShelfKey;
  /** Chapter ids, ascending. */
  chapters: number[];
}

/** `range(34, 46)` is 34 … 46. */
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const SHELVES: readonly Shelf[] = [
  { key: 'dayNight', chapters: [1, 27, 28, 29, 30, 31] },
  { key: 'homeDress', chapters: [...range(2, 7), 10, 11] },
  { key: 'wuduMosque', chapters: [8, 9, ...range(12, 15)] },
  { key: 'prayer', chapters: [...range(16, 26), 32, 33] },
  // Refuge and protection: worry, enemies, sin, the devil, anger, the False Messiah, shirk, omens.
  { key: 'hardship', chapters: [...range(34, 46), 82, 88, 92, 94, 122, 124, 125, 126, 128] },
  { key: 'lifeDeath', chapters: range(47, 60) },
  { key: 'sky', chapters: range(61, 67) },
  { key: 'food', chapters: [...range(68, 76), 127] },
  { key: 'people', chapters: [...range(77, 81), ...range(83, 87), ...range(89, 91), 93, ...range(108, 114)] },
  { key: 'travel', chapters: range(95, 105) },
  { key: 'hajj', chapters: range(115, 121) },
  { key: 'remembrance', chapters: [106, 107, 123, ...range(129, 132)] },
];

const SHELF_OF = new Map<number, ShelfKey>(SHELVES.flatMap((s) => s.chapters.map((id) => [id, s.key] as const)));

/** The shelf a chapter is on, or null for an id the book does not have. */
export function shelfOf(chapterId: number | null | undefined): ShelfKey | null {
  return chapterId == null ? null : (SHELF_OF.get(chapterId) ?? null);
}
