import type { AyahStatus } from '../../api/hifz';
import type { ReciteView } from '../recite/useReciteSession';
import type { RecitePassage } from '../recite/useRecitePassage';
import type { TestState } from './hifzTest';
import { untested } from './hifzTest';

export interface AyahTally {
  verseKey: string;
  /** Words actually tested. */
  words: number;
  missed: number;
  hinted: number;
  /** Recite only: words shown with help. Absent elsewhere, where `hinted` is all the help there was. */
  shown?: number;
  /** Recite only: words that needed a second try (they count in `hinted` too, so the ayah grades hard). */
  slipped?: number;
}
export type HifzGrade = 'again' | 'hard' | 'good';

/** Tallies per ayah, in passage order; a word is added with `missed`/`hinted` flags. */
function tally(rows: Iterable<{ verseKey: string; missed: boolean; hinted: boolean; shown?: boolean; slipped?: boolean }>): AyahTally[] {
  const byKey = new Map<string, AyahTally>();
  for (const r of rows) {
    let t = byKey.get(r.verseKey);
    if (!t) byKey.set(r.verseKey, (t = { verseKey: r.verseKey, words: 0, missed: 0, hinted: 0 }));
    t.words++;
    if (r.missed) t.missed++;
    if (r.hinted) t.hinted++;
    if (r.shown !== undefined) {
      t.shown = (t.shown ?? 0) + (r.shown ? 1 : 0);
      t.slipped = (t.slipped ?? 0) + (r.slipped ? 1 : 0);
    }
  }
  return [...byKey.values()];
}

/**
 * A word counts once it has been revealed and was not skipped by "start from". A word that was
 * both hinted and missed counts in both tallies (missed wins in grading).
 */
export function talliesFromTest(s: TestState): AyahTally[] {
  const skipped = untested(s);
  const rows = [];
  for (let i = 0; i < s.cursor; i++) {
    if (skipped.has(i)) continue;
    rows.push({ verseKey: s.words[i].verseKey, missed: s.marks[i] === 'missed', hinted: s.help[i] > 0 });
  }
  return tally(rows);
}

/**
 * Recite: a word shown with help ('helped') or that slipped on the way (said right after an amber retry)
 * is a hint, so the ayah grades hard. Words still 'hidden', 'current' or waiting to retry were not said, so missed.
 */
export function talliesFromRecite(view: Pick<ReciteView, 'words'>, passage: RecitePassage): AyahTally[] {
  const keyOf = new Map(passage.ayat.map((a) => [a.number, a.verseKey]));
  const rows = [];
  for (const w of view.words) {
    const verseKey = keyOf.get(w.ayah);
    if (!verseKey) continue;
    rows.push({ verseKey, missed: w.state === 'hidden' || w.state === 'current' || w.state === 'retry', hinted: w.state === 'helped' || w.slipped,
      shown: w.state === 'helped',
      slipped: w.slipped,
    });
  }
  return tally(rows);
}

/** One tally per ayah: tallies for the same ayah add up, in the order each ayah first appears. */
export function mergeTallies(tallies: readonly AyahTally[]): AyahTally[] {
  const byKey = new Map<string, AyahTally>();
  for (const t of tallies) {
    const have = byKey.get(t.verseKey);
    if (have) {
      have.words += t.words;
      have.missed += t.missed;
      have.hinted += t.hinted;
      if (t.shown !== undefined) have.shown = (have.shown ?? 0) + t.shown;
      if (t.slipped !== undefined) have.slipped = (have.slipped ?? 0) + t.slipped;
    } else byKey.set(t.verseKey, { ...t });
  }
  return [...byKey.values()];
}

export function gradeAyah(t: AyahTally): HifzGrade {
  if (t.missed > 0) return 'again';
  if (t.hinted > 0) return 'hard';
  return 'good';
}

/**
 * What the existing review endpoint receives, or null to send nothing: only a Memorized ayah is
 * reviewed, and a clean result counts only when the ayah is due or overdue (dates are YYYY-MM-DD).
 */
export function reviewResultFor(
  grade: HifzGrade,
  status: AyahStatus | undefined,
  nextReviewOn: string | null,
  today: string,
): 'good' | 'hard' | null {
  if (status !== 'memorized') return null;
  if (grade !== 'good') return 'hard';
  return nextReviewOn !== null && nextReviewOn <= today ? 'good' : null;
}
