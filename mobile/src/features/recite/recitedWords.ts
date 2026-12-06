import type { RecitedToday } from './recitedToday';
import type { RecitePassage } from './useRecitePassage';
import type { ReciteWord } from './useReciteSession';

/**
 * The passage's words as the Memorize tab shows them: blank before reciting, and once recited today, said
 * (in accent where the learner peeked or was given the word). Pure, so the tab computes it once per change.
 */
export function recitedWords(passage: RecitePassage, today: RecitedToday | null): ReciteWord[] {
  const help = new Map<number, boolean>();
  const paused = new Set<number>();
  const slipped = new Set<number>();
  for (const m of today?.marks ?? []) {
    if (m.kind === 'peek') help.set(m.index, false);
    else if (m.kind === 'saidForYou') help.set(m.index, true);
    else if (m.kind === 'pause') paused.add(m.index);
    else slipped.add(m.index);
  }
  let i = 0;
  return passage.ayat.flatMap((a) =>
    a.words.map((w): ReciteWord => {
      const n = i++;
      const helped = help.get(n);
      return {
        key: w.key,
        text: w.text,
        ayah: a.number,
        state: today ? (helped === undefined ? 'said' : 'helped') : 'hidden',
        slipped: slipped.has(n),
        paused: paused.has(n),
        corrected: helped === true,
      };
    }),
  );
}
