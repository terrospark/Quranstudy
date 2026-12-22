import { router } from '../../navigation/router';

/**
 * The Arabic Ladder (ADR 0022, after ADR 0013 and 0015): one course from reading the script to the
 * end of the three-book Madinah curriculum. Each chapter is a rung. Level 0 is the Ground (the
 * script); Levels 1 to 3 follow the lessons of Books 1 to 3 of Dr. V. Abdur Rahim's Madinah Arabic
 * course, in the course's order. Every rung opens one chapter (chapters.ts) with an explanation,
 * words, examples and practice, all written fresh for Jariya. Nothing is copied from the books,
 * and nothing on the ladder is Quran.
 *
 * The ladder only suggests what comes next. Every rung is always open.
 */
export type LevelId = 0 | 1 | 2 | 3;

/** One rung of the ladder. (Named Waypoint since the ladder was a route; ids start b1- for Level 1.) */
export interface Waypoint {
  /** Stable id: never renumbered, so progress survives a relabelling. */
  id: string;
  level: LevelId;
  lesson: number;
  part?: 'A' | 'B';
  /** The lesson's point, Jariya's wording. */
  point: string;
  /** A look-back rung: one question from each earlier rung of its level. */
  review?: boolean;
}

export interface Level {
  id: LevelId;
  /** A teacher of Arabic has read this level's chapters. Until then the level says so. */
  reviewed: boolean;
}

export const LEVELS: readonly Level[] = [
  { id: 0, reviewed: false },
  { id: 1, reviewed: false },
  { id: 2, reviewed: false },
  { id: 3, reviewed: false },
];

const PREFIX: Record<LevelId, string> = { 0: 'g', 1: 'b1', 2: 'b2', 3: 'b3' };

const rung =
  (level: LevelId) =>
  (lesson: number, point: string, extra: Partial<Waypoint> = {}): Waypoint => ({
    id: `${PREFIX[level]}-${String(lesson).padStart(2, '0')}${extra.part ? extra.part.toLowerCase() : ''}`,
    level,
    lesson,
    point,
    ...extra,
  });

const ground = rung(0);
const wp = rung(1);

/** The Ground: reading and saying the script. */
const GROUND: readonly Waypoint[] = [
  ground(1, 'Right to left: b, t, th, n, y'),
  ground(2, 'J, ḥ, kh and d, dh, r, z'),
  ground(3, 'S, sh and the heavy letters'),
  ground(4, 'F, q, k, l, m, h, w and alif'),
  ground(5, 'Joining letters into words'),
  ground(6, 'The short vowels a, i, u'),
  ground(7, 'A letter with no vowel'),
  ground(8, 'The long vowels ā, ī, ū'),
  ground(9, 'The endings -un, -in, -an'),
  ground(10, 'A doubled letter'),
];

const LEVEL1: readonly Waypoint[] = [
  wp(1, 'Hādhā (this)'),
  wp(2, 'Dhālika (that) and wa (and)'),
  wp(3, 'Al- (the)'),
  wp(4, 'Huwa, hiya (he, she) and fī (in)', { part: 'A' }),
  wp(4, 'Anā, anta (I, you), min (from) and ilā (to)', { part: 'B' }),
  wp(5, 'Muhammad’s book: two nouns joined, and yā'),
  wp(6, 'Hādhihi and the feminine -ah'),
  wp(7, 'Tilka (that, feminine)'),
  wp(8, 'This house, and words that say where'),
  wp(9, 'A new book: describing words, and ʿinda (has)'),
  wp(10, 'Abū, akhū (father, brother) and who went'),
  wp(11, 'His book, her book, and in it'),
  wp(12, 'Anti (you, to a woman) and allatī (who)'),
  wp(13, 'Students and Muslims: plurals, and hāʾulāʾi (these)'),
  wp(14, 'Naḥnu (we), antum (you) and ayyu (which?)'),
  wp(15, 'Qabla, baʿda (before, after) and antunna (you, women)'),
  wp(16, 'Feminine plurals in -āt'),
  wp(17, 'Things in the plural'),
  wp(18, 'Two of a thing, and kam (how many?)'),
  wp(19, 'Three to ten'),
  wp(20, 'Three to ten, with feminine things'),
  wp(21, 'A passage to read, then looking back', { review: true }),
  wp(22, 'Names and colours that never take -n'),
  wp(23, 'Those names after min'),
];

/** Every rung that has a chapter, from the ground up. */
const step2 = rung(2);

const LEVEL2: readonly Waypoint[] = [
  step2(1, 'Inna (indeed) and laʿalla (perhaps)'),
  step2(2, 'Laysa (is not)'),
  step2(3, 'Bigger and biggest, and eleven to twenty'),
  step2(4, 'The past: he went, she went, I went'),
  step2(5, 'Who did it, and what it was done to'),
  step2(6, 'Why? Because. He said that'),
  step2(7, 'We went, you all went, and kāna (was)'),
  step2(8, 'Looking back at the past', { review: true }),
  step2(9, 'He asked me, and how beautiful!'),
  step2(10, 'An action going on now: he writes'),
  step2(11, 'I write, they write, I will write'),
  step2(12, 'We write, and words that say when'),
  step2(13, 'Looking back at the action going on now', { review: true }),
  step2(14, 'Telling someone to do a thing'),
  step2(15, 'Telling someone not to'),
  step2(16, 'Yurīdu (he wants), and colours'),
  step2(17, 'An (to): I want to go'),
  step2(18, 'After an, and ka- (like)'),
  step2(19, 'Lan (will not)'),
  step2(20, 'Two of a thing, in every place'),
  step2(21, 'Lam (did not)'),
  step2(22, 'Looking back at the three endings', { review: true }),
  step2(23, 'Plurals in -īna, and the tens'),
  step2(24, 'All the numbers together'),
  step2(25, 'Kāna in full, and abūka, abāka, abīka'),
  step2(26, 'Actions that begin with w'),
  step2(27, 'Actions with a long vowel in the middle'),
  step2(28, 'Actions that end in a long vowel'),
  step2(29, 'Actions that end in a doubled letter'),
  step2(30, 'Two doers'),
  step2(31, 'Describing words match in four things'),
];

const step3 = rung(3);

const LEVEL3: readonly Waypoint[] = [
  step3(1, 'Endings that do not show'),
  step3(2, 'The wa of the moment, and hal'),
  step3(3, 'An action with no doer named'),
  step3(4, 'The one who does, and the thing done'),
  step3(5, 'More doers and things done'),
  step3(6, 'Names of places'),
  step3(7, 'Names of tools'),
  step3(8, 'Known words and the rest, and calling out'),
  step3(9, 'When the n falls away'),
  step3(10, 'A whole clause in one place'),
  step3(11, 'Naming the parts of a sentence'),
  step3(12, 'Words of when and where, and law (if only it had)'),
  step3(13, 'Let him, and let us'),
  step3(14, 'Idhā (when)'),
  step3(15, 'In (if), and whoever'),
  step3(16, 'The doubled shape: darrasa (he taught)'),
  step3(17, 'The shape with a hamzah: akhraja (he took out)'),
  step3(18, 'Actions that pass on, and oaths'),
  step3(19, 'The shape with a long a: sāʿada (he helped)'),
  step3(20, 'Taʿallama (he learnt)'),
  step3(21, 'Taʿāwana (they helped one another)'),
  step3(22, 'Inkasara (it broke)'),
  step3(23, 'Intaẓara (he waited)'),
  step3(24, 'Turning a colour, and ʿasā (perhaps)'),
  step3(25, 'Istaghfara (he asked for forgiveness), and kay (so that)'),
  step3(26, 'Actions of four letters'),
  step3(27, 'Pronouns that stand alone'),
  step3(28, 'An action named again'),
  step3(29, 'The reason for an action'),
  step3(30, 'Making clear what is meant'),
  step3(31, 'The state someone is in'),
  step3(32, 'Illā (except)'),
  step3(33, 'The n that makes an action strong'),
  step3(34, 'Words that take no n'),
];

export const ROUTE: readonly Waypoint[] = [...GROUND, ...LEVEL1, ...LEVEL2, ...LEVEL3];

/** "4A", "12": the lesson number with its part. */
export const waypointLabel = (w: Waypoint) => `${w.lesson}${w.part ?? ''}`;

export const waypointById = (id: string) => ROUTE.find((w) => w.id === id);

/** The rungs of one level, in order. Empty while that level's chapters are not written. */
export const levelRungs = (level: LevelId): readonly Waypoint[] => ROUTE.filter((w) => w.level === level);

/** The levels that have rungs to climb. */
export const openLevels = (): readonly Level[] => LEVELS.filter((l) => levelRungs(l.id).length > 0);

export function levelTally(level: LevelId, done: readonly string[]) {
  const rungs = levelRungs(level);
  return { done: rungs.filter((w) => done.includes(w.id)).length, total: rungs.length };
}

/** The level the Learner stands on: the level of the next rung, or the last one once all are done. */
export function levelOf(done: readonly string[]): LevelId {
  const next = nextChapter(done);
  if (next) return next.level;
  const open = openLevels();
  return open.length > 0 ? open[open.length - 1].id : 1;
}

/** Chapters done and total: every rung is a chapter. */
export function chapterTally(done: readonly string[]) {
  return { done: ROUTE.filter((w) => done.includes(w.id)).length, total: ROUTE.length };
}

/** The first chapter not yet done. A suggestion, never a gate. */
export const nextChapter = (done: readonly string[]): Waypoint | null => ROUTE.find((w) => !done.includes(w.id)) ?? null;

/** The rung after this one, done or not. Null at the top of the ladder. */
export function stepAfter(waypointId: string): Waypoint | null {
  const at = ROUTE.findIndex((w) => w.id === waypointId);
  return at < 0 ? null : (ROUTE[at + 1] ?? null);
}

export const openChapter = (w: Waypoint) => router.push(`/practice/grammar-chapter?wp=${encodeURIComponent(w.id)}` as never);
