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
  wp(1, 'Hādhā (this)'),
  wp(2, 'Dhālika (that) and man (who?)'),
  wp(3, 'Al- (the)'),
  wp(4, 'Huwa (he) and fī (in)', { part: 'A' }),
  wp(4, 'Anā, anta (I, you) and min (from)', { part: 'B' }),
  wp(5, 'Muhammad’s book: two nouns joined, and yā'),
  wp(6, 'Hādhihi and the feminine -ah'),
  wp(7, 'Tilka (that, feminine)'),
  wp(8, 'On, under, behind, in front of'),
  wp(9, 'A new book: describing words'),
  wp(10, 'Abū, akhū (father, brother)'),
  wp(11, 'His book, her book, and the present tense'),
  wp(12, 'Anti (you, to a woman) and ayyu (which?)'),
  wp(13, 'Hāʾulāʾi (these) and plurals in -ūna'),
  wp(14, 'Naḥnu (we) and -nā (our)'),
  wp(15, 'Qabla, baʿda (before, after)'),
  wp(16, 'Feminine plurals in -āt'),
  wp(17, 'Broken plurals'),
  wp(18, 'Two of a thing, and kam (how many?)'),
  wp(19, 'Three to ten'),
  wp(20, 'Three to ten, with feminine things'),
  wp(21, 'Looking back', { review: true }),
  wp(22, 'Names that never take -n'),
  wp(23, 'Those names after min'),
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
