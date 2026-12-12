import { router } from 'expo-router';

/**
 * The Madinah Route (ADR 0013, ADR 0015): the chapters of Book 1 of Dr. V. Abdur Rahim's Madinah
 * Arabic course, in the course's order. Each lesson is a Waypoint, and each Waypoint opens one
 * chapter (chapters.ts) with an explanation, words, examples and practice, all written fresh for
 * Jariya. Nothing is copied from the book, and nothing on the route is Quran.
 *
 * The route only suggests what comes next. Every chapter is always open.
 */
export interface Waypoint {
  /** Stable id: never renumbered, so progress survives a relabelling. */
  id: string;
  book: 1;
  lesson: number;
  part?: 'A' | 'B';
  /** The lesson's point, Jariya's wording. */
  point: string;
  /** The look-back chapter (Lesson 21): one question from each earlier chapter. */
  review?: boolean;
}

const wp = (lesson: number, point: string, extra: Partial<Waypoint> = {}): Waypoint => ({
  id: `b1-${String(lesson).padStart(2, '0')}${extra.part ? extra.part.toLowerCase() : ''}`,
  book: 1,
  lesson,
  point,
  ...extra,
});

export const ROUTE: readonly Waypoint[] = [
  wp(1, 'Pointing at something near: “this”'),
  wp(2, 'Pointing at something far: “that”, and asking “who?”'),
  wp(3, 'Making a word known with al-'),
  wp(4, '“He”, and the small word “in”', { part: 'A' }),
  wp(4, '“I”, “you”, and the small word “from”', { part: 'B' }),
  wp(5, 'Joining two nouns, and calling someone with yā'),
  wp(6, 'Feminine words, feminine “this”, and li- meaning “for”'),
  wp(7, 'Feminine “that”'),
  wp(8, 'Saying where: on, under, behind, in front of'),
  wp(9, 'Describing words, and “the one who”'),
  wp(10, 'Father and brother, and saying who has something'),
  wp(11, 'Endings that say whose, the present tense, and the thing an action is done to'),
  wp(12, '“You”, said to a woman, and “which?”'),
  wp(13, 'Plurals that end in -ūna, “these” and “those”'),
  wp(14, '“We” and “our”'),
  wp(15, 'Saying when: before, after'),
  wp(16, 'Plurals of feminine words'),
  wp(17, 'Plurals that change inside the word'),
  wp(18, 'Two of a thing, and “how many?”'),
  wp(19, 'Counting from three to ten'),
  wp(20, 'Counting feminine things'),
  wp(21, 'Look back over the lessons so far', { review: true }),
  wp(22, 'Names that take no -n'),
  wp(23, 'How those names end after a small word like “from”'),
];

/** "4A", "12": the lesson number with its part. */
export const waypointLabel = (w: Waypoint) => `${w.lesson}${w.part ?? ''}`;

export const waypointById = (id: string) => ROUTE.find((w) => w.id === id);

/** Chapters done and total: every waypoint is a chapter. */
export function chapterTally(done: readonly string[]) {
  return { done: ROUTE.filter((w) => done.includes(w.id)).length, total: ROUTE.length };
}

/** The first chapter not yet done. A suggestion, never a gate. */
export const nextChapter = (done: readonly string[]): Waypoint | null => ROUTE.find((w) => !done.includes(w.id)) ?? null;

export const openChapter = (w: Waypoint) => router.push(`/practice/grammar-chapter?wp=${encodeURIComponent(w.id)}` as never);
