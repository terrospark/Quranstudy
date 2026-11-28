/** Arabic vowel and recitation marks (fathatan … sukun, superscript alif, and the small Quranic marks). */
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;

export type Mastery = 'new' | 'learning' | 'mastered';

/** The term without its harakat: how a topic's Arabic term reads before it is started. */
export function bareLetters(term: string): string {
  return term.replace(MARKS, '');
}

/** A topic's mastery: untouched, under way, or every item mastered. */
export function masteryOf(row: { started: boolean; complete: boolean; mastered: number }): Mastery {
  if (row.complete) return 'mastered';
  return row.started || row.mastered > 0 ? 'learning' : 'new';
}

/** The term as drawn for a mastery state: the vowels appear once the topic is under way. */
export function termFor(term: string, mastery: Mastery): string {
  return mastery === 'new' ? bareLetters(term) : term;
}

/** The term's colour for its mastery: soft ink untouched, the accent while learning, gold once mastered. */
export const termColour = (j: { soft: string; accent: string; goldText: string }, m: Mastery) =>
  m === 'mastered' ? j.goldText : m === 'learning' ? j.accent : j.soft;
