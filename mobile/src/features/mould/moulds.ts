/**
 * Root and mould (ADR 0017): an Arabic word is a three-letter root poured into a pattern.
 * Everything here is plain teaching Arabic, typed for the lesson; it is not Quran text.
 */

export type MouldId = 'doer' | 'doneTo' | 'place';

export interface Root {
  /** The three root letters, in order. */
  letters: [string, string, string];
  /** What the root is about, in English. */
  en: string;
  /** The word each mould makes from this root, in English. */
  meanings: Record<MouldId, string>;
}

/** A socket is a root letter (by index) with its vowel mark, or a fixed piece of the mould. */
type Socket = { root: 0 | 1 | 2; mark?: string } | { fixed: string };

export interface Mould {
  id: MouldId;
  /** The pattern written with the model root ف ع ل. */
  pattern: string;
  /** What the mould names, in English. */
  en: string;
  rule: string;
  sockets: Socket[];
}

const FATHA = 'َ';
const KASRA = 'ِ';
const DAMMA = 'ُ';
const SUKUN = 'ْ';

export const MOULDS: Mould[] = [
  {
    id: 'doer',
    pattern: 'فَاعِل',
    en: 'the doer',
    rule: 'This mould names the one who does it.',
    sockets: [{ root: 0, mark: FATHA }, { fixed: 'ا' }, { root: 1, mark: KASRA }, { root: 2 }],
  },
  {
    id: 'doneTo',
    pattern: 'مَفْعُول',
    en: 'the done-to',
    rule: 'This mould names the one it was done to.',
    sockets: [{ fixed: 'م' + FATHA }, { root: 0, mark: SUKUN }, { root: 1, mark: DAMMA }, { fixed: 'و' }, { root: 2 }],
  },
  {
    id: 'place',
    pattern: 'مَفْعَل',
    en: 'the place',
    rule: 'This mould names where it happens.',
    sockets: [{ fixed: 'م' + FATHA }, { root: 0, mark: SUKUN }, { root: 1, mark: FATHA }, { root: 2 }],
  },
];

export const ROOTS: Root[] = [
  { letters: ['ك', 'ت', 'ب'], en: 'writing', meanings: { doer: 'a writer', doneTo: 'written', place: 'a desk, an office' } },
  { letters: ['ع', 'ل', 'م'], en: 'knowing', meanings: { doer: 'a scholar, one who knows', doneTo: 'known', place: 'a landmark, a sign on the way' } },
  { letters: ['ع', 'ب', 'د'], en: 'worship', meanings: { doer: 'a worshipper', doneTo: 'the one worshipped', place: 'a place of worship' } },
  { letters: ['ش', 'ر', 'ب'], en: 'drinking', meanings: { doer: 'one who drinks', doneTo: 'a drink', place: 'a drinking place' } },
];

export interface PouredSlot {
  text: string;
  /** True when this socket holds a root letter. */
  root: boolean;
}

/** Pour a root into a mould: the sockets in reading order and the finished word. */
export function pour(root: Root, mould: Mould): { word: string; meaning: string; slots: PouredSlot[] } {
  const slots = mould.sockets.map((s) =>
    'fixed' in s ? { text: s.fixed, root: false } : { text: root.letters[s.root] + (s.mark ?? ''), root: true },
  );
  return { word: slots.map((s) => s.text).join(''), meaning: root.meanings[mould.id], slots };
}
