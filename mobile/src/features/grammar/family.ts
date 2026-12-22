import { CHAPTERS } from './chapters';
import { seedOf, shuffled } from './shuffle';

/** One word of a family, and what its shape adds to the three letters. */
interface Shape {
  ar: string;
  note: string;
}

interface Family {
  /** The three letters, apart. */
  root: string;
  /** What the letters are about, to follow "about". */
  sense: string;
  words: readonly Shape[];
}

/** A family as the page draws it: each word with the meaning its own rung gave it. */
export interface FamilyWord extends Shape {
  en: string;
}
export interface WordFamily {
  root: string;
  sense: string;
  words: readonly FamilyWord[];
  /** The order the meanings are asked in, as places in `words`. */
  asks: readonly number[];
}

/**
 * Word families (ADR 0029): on the rung that brings the last of them, the words one root has given
 * so far are met side by side. The rungs teach each shape alone; here they are told apart. This is
 * lesson Arabic, not Quran. Meanings are not written here: they are read from the rung that taught
 * the word.
 */
export const FAMILIES: Readonly<Record<string, Family>> = {
  'b3-04': {
    root: 'ك ت ب',
    sense: 'writing',
    words: [
      { ar: 'كَتَبَ', note: 'Just the three letters: the act, done.' },
      { ar: 'يَكْتُبُ', note: 'A ya in front: it is going on now, or still to come.' },
      { ar: 'كُتِبَ', note: 'The vowels turn to u, then i: it was done, and nobody says by whom.' },
      { ar: 'كَاتِبٌ', note: 'A long a after the first letter: the one who does it.' },
      { ar: 'مَكْتُوبٌ', note: 'Ma in front and a long u inside: the thing it was done to.' },
    ],
  },
  'b3-06': {
    root: 'د خ ل',
    sense: 'going in',
    words: [
      { ar: 'دَخَلَ', note: 'Just the three letters: the act, done.' },
      { ar: 'الدُّخُولُ', note: 'A long u inside: the name of the act.' },
      { ar: 'دَاخِلٌ', note: 'A long a after the first letter: the one who does it.' },
      { ar: 'مَدْخَلٌ', note: 'Ma in front: the place of it.' },
    ],
  },
  'b3-16': {
    root: 'د ر س',
    sense: 'studying',
    words: [
      { ar: 'دَرَسَ', note: 'Just the three letters: the act, done.' },
      { ar: 'دَرَّسَ', note: 'The middle letter doubled: he had others do it.' },
      { ar: 'تَدْرِيسٌ', note: 'Ta in front and a long i inside: the name of the doubled act.' },
      { ar: 'الْمُدَرِّسُ', note: 'Mu in front of the doubled shape: the one who does that.' },
      { ar: 'مَدْرَسَةٌ', note: 'Ma in front: the place of it.' },
    ],
  },
  'b3-17': {
    root: 'خ ر ج',
    sense: 'going out',
    words: [
      { ar: 'خَرَجَ', note: 'Just the three letters: the act, done.' },
      { ar: 'الْخُرُوجُ', note: 'A long u inside: the name of the act.' },
      { ar: 'مَخْرَجٌ', note: 'Ma in front: the place of it.' },
      { ar: 'أَخْرَجَ', note: 'A hamzah in front: he made something else do it.' },
    ],
  },
  'b3-20': {
    root: 'ع ل م',
    sense: 'knowing',
    words: [
      { ar: 'عَلَّمَ', note: 'The middle letter doubled: he brought someone else to know.' },
      { ar: 'مُعَلِّمٌ', note: 'Mu in front of the doubled shape: the one who does that.' },
      { ar: 'تَعْلِيمٌ', note: 'Ta in front and a long i inside: the name of the doubled act.' },
      { ar: 'تَعَلَّمَ', note: 'Ta in front of the doubled shape: the act comes back to him, he took it in.' },
      { ar: 'تَعَلُّمٌ', note: 'The same, with u on the doubled letter: the name of taking it in.' },
    ],
  },
  'b3-22': {
    root: 'ك س ر',
    sense: 'breaking',
    words: [
      { ar: 'كَسَرَ', note: 'Just the three letters: somebody did it.' },
      { ar: 'كَسَّرَ', note: 'The middle letter doubled: done hard, into many pieces.' },
      { ar: 'اِنْكَسَرَ', note: 'In in front: it happened to the thing, and nobody is named.' },
      { ar: 'مَكْسُورٌ', note: 'Ma in front and a long u inside: the thing it was done to.' },
    ],
  },
  'b3-23': {
    root: 'س م ع',
    sense: 'hearing',
    words: [
      { ar: 'سَمِعَ', note: 'Just the three letters: the sound reached him.' },
      { ar: 'أَسْمَعَ', note: 'A hamzah in front: he made it reach someone else.' },
      { ar: 'اِسْتَمَعَ', note: 'A ta after the first letter: he set himself to it, on purpose.' },
    ],
  },
  'b3-28': {
    root: 'ج ل س',
    sense: 'sitting',
    words: [
      { ar: 'جَلَسَ', note: 'Just the three letters: the act, done.' },
      { ar: 'جَالِسٌ', note: 'A long a after the first letter: the one who does it.' },
      { ar: 'مَجْلِسٌ', note: 'Ma in front: the place of it.' },
      { ar: 'أَجْلَسَ', note: 'A hamzah in front: he made someone else do it.' },
      { ar: 'جَلْسَةٌ', note: 'A on the first letter: it happened once.' },
      { ar: 'جِلْسَةٌ', note: 'I on the first letter: the way it is done.' },
    ],
  },
  'b3-34': {
    root: 'ف ت ح',
    sense: 'opening',
    words: [
      { ar: 'فَتَحَ', note: 'Just the three letters: somebody did it.' },
      { ar: 'فُتِحَ', note: 'The vowels turn to u, then i: it was done, and nobody says by whom.' },
      { ar: 'اِنْفَتَحَ', note: 'In in front: it happened by itself.' },
      { ar: 'مَفْتُوحٌ', note: 'Ma in front and a long u inside: the thing it was done to.' },
      { ar: 'مِفْتَاحٌ', note: 'Mi in front and a long a inside: the tool for it.' },
      { ar: 'مَفَاتِيحُ', note: 'The same tool, opened up inside: more than two of them.' },
    ],
  },
};

/** What the rung that taught this word said it means. The Ground gives sounds, so it is passed over. */
export function taughtMeaning(ar: string): string | null {
  for (const c of CHAPTERS) {
    if (c.id.startsWith('g-')) continue;
    const word = c.words.find((w) => w.ar === ar);
    if (word) return word.en;
  }
  return null;
}

/** The family met on this rung, its tiles and its questions in a new order each visit. */
export function familyOf(waypointId: string, visit = 0): WordFamily | null {
  const family = FAMILIES[waypointId];
  if (!family) return null;
  const known = family.words.flatMap((w) => {
    const en = taughtMeaning(w.ar);
    return en === null ? [] : [{ ...w, en }];
  });
  const seed = seedOf(`${waypointId}.family`) + visit;
  const words = shuffled(known, seed);
  return { root: family.root, sense: family.sense, words, asks: shuffled(words.map((_, i) => i), seed + 1) };
}
