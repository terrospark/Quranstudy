import { stopById, type Stop } from './stops';

/**
 * The Madinah Route (ADR 0013). This is the order of lessons in Book 1 of Dr. V. Abdur Rahim's
 * Madinah Arabic course, followed through the Mushaf. Each lesson is a Waypoint. A Waypoint holds
 * no Arabic: it points at Stops, and every Stop is a real ayah. Each grammar point is written in
 * Jariya's own words. Nothing is taken from the book.
 *
 * Where a lesson's point has no clear Quran example, the route says so plainly ("none"). It never
 * makes up a sentence to fill the gap.
 *
 * The route only suggests what comes next. Every waypoint is always open.
 */
export type WaypointKind = 'stop' | 'reuse' | 'none' | 'checkpoint';

export interface Waypoint {
  /** Stable id: never renumbered, so progress survives a relabelling. */
  id: string;
  book: 1;
  lesson: number;
  part?: 'A' | 'B';
  /** The lesson's point, Jariya's wording. */
  point: string;
  kind: WaypointKind;
  /** Stops visited at this waypoint (for 'reuse', Stops met earlier). */
  stopIds: readonly string[];
  /** Parts of the lesson with no clear Quran example yet. */
  none?: readonly string[];
}

const wp = (lesson: number, point: string, stopIds: readonly string[], extra: Partial<Waypoint> = {}): Waypoint => ({
  id: `b1-${String(lesson).padStart(2, '0')}${extra.part ? extra.part.toLowerCase() : ''}`,
  book: 1,
  lesson,
  point,
  kind: 'stop',
  stopIds,
  ...extra,
});

export const ROUTE: readonly Waypoint[] = [
  wp(1, 'Pointing at something near: “this”', ['route-this']),
  wp(2, 'Pointing at something far: “that”', ['route-that']),
  wp(3, 'Making a word known with al-', ['route-the']),
  wp(4, '“He”, and the small word “in”', ['route-he', 'preposition-in'], { part: 'A' }),
  wp(4, '“I”, and the small word “from”', ['route-i', 'route-from'], { part: 'B' }),
  wp(5, 'Joining two nouns, and calling someone with yā', ['idafa-king', 'route-call'], {
    none: ['The joining hamza at the start of a word (a rule of pronunciation, not of one word)'],
  }),
  wp(6, 'Feminine “this”, and li- meaning “for”', ['route-this-f', 'route-for']),
  wp(7, 'Feminine “that”', ['route-that-f']),
  wp(8, 'Saying where: “behind” and words like it', ['route-behind'], { none: ['The word for “sat”'] }),
  wp(9, 'Describing words, and “the one who”', ['naat-flowing', 'route-who']),
  wp(10, 'Father and brother, and saying who owns', ['route-father', 'route-has'], {
    none: ['Men’s names that end in -a'],
  }),
  wp(11, 'Pronouns joined to the end, the present tense, and the thing an action is done to', [
    'route-in-it',
    'present-entering',
    'object-burdens',
  ]),
  wp(12, '“You”, said to a woman, and feminine “which”', ['route-you-f', 'route-which-f']),
  wp(13, 'Plurals, and “those”', ['route-successful', 'route-those']),
  wp(14, 'The pronoun “we”', ['route-we']),
  wp(15, 'Saying when: before, after', ['route-before'], { none: ['“You”, said to many women'] }),
  wp(16, 'Plural of feminine words', ['route-heavens']),
  wp(17, 'More plurals: look again at the plurals you have met', ['route-successful', 'route-heavens'], { kind: 'reuse' }),
  wp(18, 'Two of a thing (the dual)', ['dual-eyes'], { none: ['“How many?” followed by the thing counted'] }),
  wp(19, 'Counting from three to ten', ['route-three-days']),
  wp(20, 'Counting feminine things', ['route-three']),
  wp(21, 'Look back over Book 1', [], { kind: 'checkpoint' }),
  wp(22, 'Names that take no -n', ['route-maryam']),
  wp(23, 'How those names end after a preposition', ['route-ibrahim']),
];

/** "4A", "12": the lesson number with its part. */
export const waypointLabel = (w: Waypoint) => `${w.lesson}${w.part ?? ''}`;

export const waypointById = (id: string) => ROUTE.find((w) => w.id === id);

/** A waypoint's Stops (missing ids dropped, so a renamed Stop never crashes the route). */
export const waypointStops = (w: Waypoint): Stop[] => w.stopIds.map(stopById).filter((s): s is Stop => s !== undefined);

/** Waypoints that can be found: those with their own Quran example. */
export const countable = (w: Waypoint) => w.kind === 'stop';

export const isWaypointFound = (w: Waypoint, found: readonly string[]) => {
  const stops = waypointStops(w);
  return stops.length > 0 && stops.every((s) => found.includes(s.id));
};

/** Found and total, over waypoints that have a Quran example. */
export function routeTally(found: readonly string[]) {
  const all = ROUTE.filter(countable);
  return { found: all.filter((w) => isWaypointFound(w, found)).length, total: all.length };
}

/** Next suggestion: the first waypoint with a Stop not yet found. A suggestion, never a gate. */
export function nextOnRoute(found: readonly string[]): { waypoint: Waypoint; stop: Stop } | null {
  for (const w of ROUTE) {
    if (!countable(w)) continue;
    const stop = waypointStops(w).find((s) => !found.includes(s.id));
    if (stop) return { waypoint: w, stop };
  }
  return null;
}

/** The ayah the Field Book reads back: by Lesson 11 a Learner has met four of its words. */
export const HOME_AYAH = '2:2';
