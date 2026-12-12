/**
 * Where each letter is made (ADR 0017), after the classical scheme of the makharij.
 * Coordinates are in the 350 × 330 side view of the head drawn by MakhrajScreen:
 * the lips on the left, the throat on the right.
 */

export interface Place {
  id: string;
  name: string;
  how: string;
  x: number;
  y: number;
}

export interface Letter {
  letter: string;
  /** The letter's name, for the screen reader. */
  name: string;
  place: string;
}

export const PLACES: Place[] = [
  { id: 'lips', name: 'The two lips', how: 'Bāʾ and mīm close the lips together. Wāw rounds them without closing.', x: 40, y: 128 },
  { id: 'lipTeeth', name: 'Lip and teeth', how: 'The inside of the lower lip meets the tips of the upper front teeth.', x: 52, y: 138 },
  { id: 'teethEdges', name: 'Between the teeth', how: 'The tip of the tongue touches the edges of the upper front teeth.', x: 68, y: 140 },
  { id: 'whistle', name: 'Tongue tip, near the front teeth', how: 'The tip of the tongue comes close to the front teeth and leaves a narrow gap, so the air whistles.', x: 78, y: 132 },
  { id: 'tipRoots', name: 'Tongue tip and gum ridge', how: 'The tip of the tongue presses on the gums at the roots of the upper front teeth.', x: 94, y: 118 },
  { id: 'nun', name: 'Tip of the tongue', how: 'The tip of the tongue rests just behind the upper front teeth, and the sound also comes through the nose.', x: 88, y: 122 },
  { id: 'ra', name: 'Tip and top of the tongue', how: 'The tip of the tongue, with a little of its top, touches just behind the place of nūn.', x: 100, y: 116 },
  { id: 'lam', name: 'Front edges of the tongue', how: 'The front edges of the tongue press along the gums above the upper teeth.', x: 110, y: 120 },
  { id: 'side', name: 'The side of the tongue', how: 'One or both sides of the tongue press against the upper back teeth. Arabic is called the language of this letter.', x: 132, y: 130 },
  { id: 'middle', name: 'Middle of the tongue', how: 'The middle of the tongue rises to the hard roof of the mouth.', x: 160, y: 104 },
  { id: 'kaf', name: 'Back of the tongue', how: 'The back of the tongue meets the roof of the mouth, a little further forward than qāf.', x: 214, y: 108 },
  { id: 'qaf', name: 'Furthest back of the tongue', how: 'The very back of the tongue meets the soft palate, further back than kāf.', x: 236, y: 114 },
  { id: 'nearThroat', name: 'Top of the throat', how: 'The part of the throat nearest the mouth.', x: 274, y: 160 },
  { id: 'midThroat', name: 'Middle of the throat', how: 'The throat narrows in its middle. Nothing in the mouth moves.', x: 278, y: 214 },
  { id: 'deepThroat', name: 'Deep in the throat', how: 'The deepest place of all, where the breath is held and let go.', x: 280, y: 270 },
  { id: 'cavity', name: 'The open mouth and throat', how: 'A long vowel. The air flows out of the open mouth and throat and nothing stops it.', x: 180, y: 168 },
];

export const LETTERS: Letter[] = [
  { letter: 'ء', name: 'hamzah', place: 'deepThroat' },
  { letter: 'ه', name: 'hāʾ', place: 'deepThroat' },
  { letter: 'ع', name: 'ʿayn', place: 'midThroat' },
  { letter: 'ح', name: 'ḥāʾ', place: 'midThroat' },
  { letter: 'غ', name: 'ghayn', place: 'nearThroat' },
  { letter: 'خ', name: 'khāʾ', place: 'nearThroat' },
  { letter: 'ق', name: 'qāf', place: 'qaf' },
  { letter: 'ك', name: 'kāf', place: 'kaf' },
  { letter: 'ج', name: 'jīm', place: 'middle' },
  { letter: 'ش', name: 'shīn', place: 'middle' },
  { letter: 'ي', name: 'yāʾ', place: 'middle' },
  { letter: 'ض', name: 'ḍād', place: 'side' },
  { letter: 'ل', name: 'lām', place: 'lam' },
  { letter: 'ن', name: 'nūn', place: 'nun' },
  { letter: 'ر', name: 'rāʾ', place: 'ra' },
  { letter: 'ط', name: 'ṭāʾ', place: 'tipRoots' },
  { letter: 'د', name: 'dāl', place: 'tipRoots' },
  { letter: 'ت', name: 'tāʾ', place: 'tipRoots' },
  { letter: 'ص', name: 'ṣād', place: 'whistle' },
  { letter: 'ز', name: 'zāy', place: 'whistle' },
  { letter: 'س', name: 'sīn', place: 'whistle' },
  { letter: 'ظ', name: 'ẓāʾ', place: 'teethEdges' },
  { letter: 'ذ', name: 'dhāl', place: 'teethEdges' },
  { letter: 'ث', name: 'thāʾ', place: 'teethEdges' },
  { letter: 'ف', name: 'fāʾ', place: 'lipTeeth' },
  { letter: 'ب', name: 'bāʾ', place: 'lips' },
  { letter: 'م', name: 'mīm', place: 'lips' },
  { letter: 'و', name: 'wāw', place: 'lips' },
  { letter: 'ا', name: 'alif', place: 'cavity' },
];

const byId = new Map(PLACES.map((p) => [p.id, p]));

export function placeOf(letter: string): Place | undefined {
  const l = LETTERS.find((x) => x.letter === letter);
  return l ? byId.get(l.place) : undefined;
}

/** The letters made at the same place, in the order of LETTERS. */
export function lettersAt(placeId: string): string[] {
  return LETTERS.filter((l) => l.place === placeId).map((l) => l.letter);
}
