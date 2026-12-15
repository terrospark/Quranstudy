import { ROUTE, levelRungs, type Waypoint } from './route';

/**
 * The sentence that grows (ADR 0019): Level 1 as one Arabic sentence that gets longer as the
 * Learner walks the Arabic Ladder, from "This is a book" to "There are three new books on the
 * desk". Each stage belongs to the chapter that teaches what it adds; `fresh` marks those words.
 *
 * Plain teaching Arabic written for Jariya, never Quran text and never copied from the book.
 */
export interface SentencePart {
  ar: string;
  fresh: boolean;
}

export interface SentenceStage {
  /** The Waypoint id of the chapter that adds this stage. */
  from: string;
  parts: SentencePart[];
  english: string;
  /** What the chapter added, in plain English. */
  added: string;
}

const stage = (from: string, parts: [string, 0 | 1][], english: string, added: string): SentenceStage => ({
  from,
  parts: parts.map(([ar, fresh]) => ({ ar, fresh: fresh === 1 })),
  english,
  added,
});

export const SENTENCE: readonly SentenceStage[] = [
  stage('b1-01', [['هَذَا', 1], ['كِتَابٌ', 1]], 'This is a book.', 'Hādhā (this)'),
  stage('b1-02', [['ذَلِكَ', 1], ['كِتَابٌ', 0]], 'That is a book.', 'Dhālika (that)'),
  stage('b1-03', [['الْكِتَابُ', 1], ['جَدِيدٌ', 1]], 'The book is new.', 'Al- (the)'),
  stage('b1-04a', [['الْكِتَابُ', 0], ['فِي الْبَيْتِ', 1]], 'The book is in the house.', 'Fī (in)'),
  stage('b1-05', [['كِتَابُ مُحَمَّدٍ', 1], ['فِي الْبَيْتِ', 0]], 'Muhammad’s book is in the house.', 'Muhammad’s book'),
  stage('b1-08', [['كِتَابُ مُحَمَّدٍ', 0], ['عَلَى الْمَكْتَبِ', 1]], 'Muhammad’s book is on the desk.', 'ʿAlā (on)'),
  stage(
    'b1-09',
    [['كِتَابُ مُحَمَّدٍ', 0], ['الْجَدِيدُ', 1], ['عَلَى الْمَكْتَبِ', 0]],
    'Muhammad’s new book is on the desk.',
    'Jadīd (new)',
  ),
  stage(
    'b1-11',
    [['كِتَابُهُ', 1], ['الْجَدِيدُ', 0], ['عَلَى الْمَكْتَبِ', 0]],
    'His new book is on the desk.',
    '-hu (his)',
  ),
  stage(
    'b1-17',
    [['كُتُبُهُ', 1], ['الْجَدِيدَةُ', 1], ['عَلَى الْمَكْتَبِ', 0]],
    'His new books are on the desk.',
    'Kutub (books)',
  ),
  stage(
    'b1-19',
    [['عَلَى الْمَكْتَبِ', 0], ['ثَلَاثَةُ كُتُبٍ', 1], ['جَدِيدَةٍ', 0]],
    'There are three new books on the desk.',
    'Thalāthah (three)',
  ),
];

const order = (id: string) => ROUTE.findIndex((w) => w.id === id);

/** The sentence as it stands at a stop: the latest stage at or before it on the route. */
export function sentenceAt(waypointId: string): SentenceStage {
  const here = order(waypointId);
  let found = SENTENCE[0];
  for (const s of SENTENCE) if (here >= 0 && order(s.from) <= here) found = s;
  return found;
}

/** The rungs the sentence runs along: the level that builds it. */
export const sentenceRungs = (): readonly Waypoint[] => levelRungs(1);

/** Whether a rung has a sentence to show: only on the level that builds it. */
export const hasSentence = (waypointId: string) => sentenceRungs().some((w) => w.id === waypointId);

/** Whether this chapter adds to the sentence. */
export const stopAdds = (waypointId: string) => SENTENCE.some((s) => s.from === waypointId);
