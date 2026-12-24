import { CHAPTERS } from './chapters';
import { NOTICE } from './content/notice';
import { ENDING_BEFORE, endingFor } from './ending';
import { layoutOf } from './pages';
import { noteWords } from './signs';

/**
 * Every Arabic text drawn by `TaughtWord`: the words of the look pages above the Ground, its notice pages, the
 * words the note shows large, and the ending card. tools/words/bake.py draws exactly these, and a test
 * fails when one has no outline.
 */
export function taughtTexts(): string[] {
  const rungs = CHAPTERS.filter((c) => layoutOf(c.id) === 2);
  const ending = ENDING_BEFORE.flatMap((b) => [b.ar, ...[true, false].map((known) => endingFor({ before: b.id, known }).word)]);
  const texts = [
    ...rungs.flatMap((c) => [...c.words.map((w) => w.ar), ...c.teach.flatMap((t) => noteWords(t, c.id))]),
    ...Object.values(NOTICE).flatMap((n) => n.words.map((w) => w.ar)),
    ...ending.filter((t) => t !== ''),
  ];
  return [...new Set(texts.map((t) => t.normalize('NFC').trim()))].sort();
}
