import type { Sign } from './content/notice';
import { ROUTE } from './route';

/**
 * Which signs a taught word carries (ADR 0030). A sign is a coloured shape on the part of the word
 * that means something: a bead on the last vowel, a bar under al-, dots under the feminine ending. A
 * word carries only what the ladder has already taught: in full in the rung that teaches it and the
 * next one, and after that on a tap, so nobody comes to read the beads in place of the vowel marks.
 */
const TAUGHT: Readonly<Record<string, readonly Sign[]>> = {
  'b1-01': ['u', 'n'],
  'b1-03': ['al', 'u', 'n'],
  'b1-04a': ['i'],
  'b1-04b': ['i'],
  'b1-05': ['i'],
  'b1-06': ['taa'],
  'b1-08': ['i'],
  'b1-11': ['a'],
  'b1-19': ['i', 'taa'],
  'b1-22': ['u'],
  'b1-23': ['a', 'i'],
};

export const signsTaught = (waypointId: string): readonly Sign[] => TAUGHT[waypointId] ?? [];

/**
 * Words whose last vowel changes with their place in the sentence although they have neither al- nor
 * the doubled mark. Any other bare word is taken as one that never changes (“he”, “you”, “under”, “he
 * sat”) and gets no bead, because a bead would say its vowel is an ending.
 */
const CHANGES = new Set(
  [
    'بَيْتُ', 'كِتَابُ', 'أَيُّ', 'مَسَاجِدُ',
    'ثَلَاثُ', 'أَرْبَعُ', 'خَمْسُ', 'سِتُّ', 'سَبْعُ', 'تِسْعُ', 'عَشْرُ',
    'أَحْمَدُ', 'عُمَرُ', 'فَاطِمَةُ', 'مَكَّةُ', 'مَكَّةَ', 'لِأَحْمَدَ', 'عُمَرَ', 'فَاطِمَةَ',
    'أَبْيَضُ', 'أَسْوَدُ', 'أَحْمَرُ', 'جَوْعَانُ', 'عَطْشَانُ',
  ].map((t) => t.normalize('NFC')),
);

const VOWEL: Readonly<Record<string, readonly Sign[]>> = {
  '\u064F': ['u'],
  '\u064C': ['u', 'n'],
  '\u0650': ['i'],
  '\u064D': ['i', 'n'],
  '\u064E': ['a'],
  '\u064B': ['a', 'n'],
};
const DOUBLED = /[\u064B-\u064D]/;

/** Every sign a word could carry, read from its last mark, its al- and its ة. A phrase is judged by its last word. */
export function signsOf(text: string): Sign[] {
  const word = text.normalize('NFC').trim().split(/\s+/).pop() ?? '';
  // NFC writes the vowel before the shaddah, so the last vowel may stand one place back.
  const last = word.replace(/\u0651$/, '').slice(-1);
  const al = word.startsWith('ال');
  const changes = al || DOUBLED.test(last) || CHANGES.has(word);
  return [
    ...(changes ? (VOWEL[last] ?? []) : []),
    ...(al && (VOWEL[last] ?? []).length > 0 ? (['al'] as const) : []),
    ...(/ة[\u064B-\u0652]*$/.test(word) ? (['taa'] as const) : []),
  ];
}

const pickSigns = (text: string, known: ReadonlySet<Sign>): Sign[] => {
  const all = signsOf(text);
  // The second bead belongs to the first: it is never drawn alone, and never missing where the mark is doubled.
  return all.filter((s) => (s === 'n' ? all.some((v) => 'uia'.includes(v) && known.has(v)) : known.has(s)));
};

export interface Signs {
  /** Drawn at once: taught in this rung or the one before it. */
  now: readonly Sign[];
  /** Drawn after a tap: everything taught up to this rung. */
  tapped: readonly Sign[];
}

/** The signs of a word as a rung shows it. */
export function signsFor(text: string, waypointId: string): Signs {
  const at = ROUTE.findIndex((w) => w.id === waypointId);
  const upTo = ROUTE.slice(0, at + 1).map((w) => signsTaught(w.id));
  return { now: pickSigns(text, new Set(upTo.slice(-2).flat())), tapped: pickSigns(text, new Set(upTo.flat())) };
}

/** How the note writes each sign when it names it: the mark on its own short line, or the letters themselves. */
const NAMED: readonly (readonly [RegExp, Sign])[] = [
  [/ـ[ٌُ]/, 'u'],
  [/ـٌ/, 'n'],
  [/ـ[ٍِ]/, 'i'],
  [/ـ[ًَ]/, 'a'],
  [/(?<![\u0621-\u0652])الْ(?![\u0621-\u0652])/, 'al'],
  [/(?<![\u0621-\u0652])ة(?![\u0621-\u0652])/, 'taa'],
];

/** The signs an idea of the note speaks about, among those its rung teaches. */
export const signsNamed = (idea: string, waypointId: string): Sign[] =>
  NAMED.filter(([how, sign]) => how.test(idea.normalize('NFC')) && signsTaught(waypointId).includes(sign)).map(([, sign]) => sign);

/** The most words an idea shows large: a before and an after. */
export const NOTE_MOST = 2;

/** The words of an idea that carry what it speaks about, to be shown large under it, in the order it names them. */
export function noteWords(idea: string, waypointId: string): string[] {
  const named = signsNamed(idea, waypointId);
  if (named.length === 0) return [];
  const words = idea
    .normalize('NFC')
    .split(/[^\u0621-\u0652\u0670]+/)
    .filter((t) => /[\u0621-\u064A]/.test(t) && !t.includes('ـ') && t !== 'ة' && t !== 'الْ');
  return [...new Set(words)].filter((t) => signsFor(t, waypointId).now.some((s) => s !== 'al' || named.includes('al'))).slice(0, NOTE_MOST);
}
