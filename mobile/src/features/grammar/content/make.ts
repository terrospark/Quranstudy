import type { ArEn } from '../chapters';

/**
 * Ladder Practice: the drills of the Arabic Ladder (ADR 0014). They follow the kinds of drill the Madinah
 * course uses (read and understand, fill the gap, change the word) in the same lesson order, but
 * every sentence is written fresh for Jariya. Nothing is copied from the book.
 *
 * These are practice sentences in plain Arabic, NOT Quran. They are shown in the Arabic UI font,
 * always labelled as practice, and never sent to Review. No Quran text may be typed here: Quran
 * examples live in Stops and come from the Mushaf.
 *
 * `answer` is the index of the right option. `ar` uses ـــ for the gap.
 */
export interface Drill {
  /** Stable: `${waypointId}.${n}`. */
  id: string;
  /** What to do, in English. */
  prompt: string;
  /** The practice sentence, if any. */
  ar?: string;
  options: readonly string[];
  /** The options are Arabic (set in the Arabic font, right to left). */
  optionsAr: boolean;
  answer: number;
  /** Shown once the right option is chosen. */
  why: string;
}

/** Builders for the ladder's content files. The right option is always written first (index 0). */
export type Raw = Omit<Drill, 'id'>;

export const w = (ar: string, en: string): ArEn => ({ ar, en });

export const meaning = (ar: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt: 'What does this mean?',
  ar,
  options,
  optionsAr: false,
  answer,
  why,
});
/** Reading practice for the Ground: the Arabic is shown, the options are how it sounds. */
export const say = (ar: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt: 'How is this read?',
  ar,
  options,
  optionsAr: false,
  answer,
  why,
});
export const fill = (prompt: string, ar: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt,
  ar,
  options,
  optionsAr: true,
  answer,
  why,
});
export const pick = (prompt: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt,
  options,
  optionsAr: true,
  answer,
  why,
});
