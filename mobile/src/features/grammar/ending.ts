/**
 * "Watch the ending fall" (ADR 0017): the first piece of the Route's colour system. A word's last
 * vowel is drawn as a bead: above the line for -u, below it for -i. Two beads are the -n sound
 * (tanwin); al- takes one away. A small word like "in" or "from" pulls the bead below the line.
 *
 * Plain teaching Arabic written for Jariya, never Quran text and never copied from the book.
 */
export type BeforeId = 'none' | 'fi' | 'min';

export const ENDING_BEFORE: readonly { id: BeforeId; ar: string; en: string }[] = [
  { id: 'none', ar: '', en: 'Nothing' },
  { id: 'fi', ar: 'فِي', en: 'In' },
  { id: 'min', ar: 'مِنْ', en: 'From' },
];

export interface Ending {
  /** The small word in front, or '' when there is none. */
  before: string;
  word: string;
  english: string;
  place: 'above' | 'below';
  marks: 1 | 2;
  sound: 'u' | 'un' | 'i' | 'in';
  why: string;
}

const STEM = 'بَيْت';
const AL = 'الْ';
const MARK = { u: 'ُ', un: 'ٌ', i: 'ِ', in: 'ٍ' } as const;

export function endingFor({ before, known }: { before: BeforeId; known: boolean }): Ending {
  const b = ENDING_BEFORE.find((x) => x.id === before) ?? ENDING_BEFORE[0];
  const fell = b.id !== 'none';
  const sound = fell ? (known ? 'i' : 'in') : known ? 'u' : 'un';
  const noun = known ? 'the house' : 'a house';
  return {
    before: b.ar,
    word: (known ? AL : '') + STEM + MARK[sound],
    english: fell ? `${b.en} ${noun}` : noun[0].toUpperCase() + noun.slice(1),
    place: fell ? 'below' : 'above',
    marks: known ? 1 : 2,
    sound,
    why: fell
      ? `A small word like “${b.en.toLowerCase()}” pulls the ending mark down, from above the last letter to below it.`
      : known
        ? 'The word for “the” takes away the second mark, so one mark is left.'
        : 'The mark is written twice. That is the “a” in “a house”.',
  };
}

/** The chapters that teach al-, "in" and "from". */
const CHAPTERS_WITH_ENDING_FALL = new Set(['b1-03', 'b1-04a', 'b1-04b']);
export const endingFallFor = (waypointId: string) => CHAPTERS_WITH_ENDING_FALL.has(waypointId);
