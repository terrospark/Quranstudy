import type { RecitePassage } from '../recite/useRecitePassage';

export type HideUnit = 'word' | 'ayah';
export type WordMark = 'hidden' | 'faint' | 'shown' | 'missed';

/** `text` is the API's own, untouched: hiding is drawing a blank, never editing the word. */
export interface TestWord {
  key: string;
  text: string;
  audioUrl: string | null;
  /** The ayah's number within its surah. */
  ayah: number;
  verseKey: string;
  /** The word's glyph and the printed page whose font draws it. */
  codeV2?: string;
  page?: number;
}

export interface TestState {
  words: TestWord[];
  marks: WordMark[];
  /** Index of the next word to reveal; words before it are revealed (shown, faint-then-shown, or missed). */
  cursor: number;
  unit: HideUnit;
  /** Per word: 0 no help, 1 faint shown, 2 audio played (both count as one hint for the word). */
  help: number[];
  complete: boolean;
  /** Words before this index were revealed by "start from" and are not tested. */
  startedAt: number;
}

export type TestAction =
  | { type: 'reveal' }
  | { type: 'hint' }
  | { type: 'dontKnow' }
  | { type: 'toggleMissed'; index: number }
  | { type: 'startFrom'; index: number }
  | { type: 'restart' };

export function testWords(passage: RecitePassage): TestWord[] {
  return passage.ayat.flatMap((a) =>
    a.words.map((w) => ({ key: w.key, text: w.text, audioUrl: w.audioUrl, ayah: a.number, verseKey: a.verseKey, codeV2: w.codeV2, page: w.page })),
  );
}

function begin(words: TestWord[], unit: HideUnit, startAt: number): TestState {
  const at = Math.max(0, Math.min(Math.trunc(startAt) || 0, words.length));
  return {
    words,
    marks: words.map((_, i): WordMark => (i < at ? 'shown' : 'hidden')),
    cursor: at,
    unit,
    help: words.map(() => 0),
    complete: at === words.length,
    startedAt: at,
  };
}

export function initialTestState(passage: RecitePassage, unit: HideUnit, startAt = 0): TestState {
  return begin(testWords(passage), unit, startAt);
}

/** Indexes revealed by "start from"; they are left out of any tally. */
export function untested(s: TestState): ReadonlySet<number> {
  return new Set(Array.from({ length: s.startedAt }, (_, i) => i));
}

/** Reveals the next word, or the rest of its ayah in ayah unit, with the given mark. Help is kept. */
function revealNext(s: TestState, mark: 'shown' | 'missed'): TestState {
  const first = s.words[s.cursor];
  let end = s.cursor + 1;
  if (s.unit === 'ayah') while (end < s.words.length && s.words[end].ayah === first.ayah) end++;
  const marks = s.marks.map((m, i) => (i >= s.cursor && i < end ? mark : m));
  return { ...s, marks, cursor: end, complete: end === s.words.length };
}

export function testReducer(s: TestState, a: TestAction): TestState {
  switch (a.type) {
    case 'restart':
      return begin(s.words, s.unit, 0);
    case 'toggleMissed': {
      const i = a.index;
      if (!Number.isInteger(i) || i < 0 || i >= s.cursor || i < s.startedAt) return s;
      const mark = s.marks[i];
      if (mark !== 'shown' && mark !== 'missed') return s;
      return { ...s, marks: s.marks.map((m, j) => (j === i ? (mark === 'shown' ? 'missed' : 'shown') : m)) };
    }
    default:
      break;
  }
  if (s.complete) return s;
  switch (a.type) {
    case 'reveal':
      return revealNext(s, 'shown');
    case 'dontKnow':
      return revealNext(s, 'missed');
    case 'hint': {
      const c = s.cursor;
      if (s.help[c] >= 2) return s;
      return {
        ...s,
        marks: s.marks.map((m, i) => (i === c ? 'faint' : m)),
        help: s.help.map((h, i) => (i === c ? h + 1 : h)),
      };
    }
    case 'startFrom':
      return begin(s.words, s.unit, a.index);
  }
}
