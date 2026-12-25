import { mixed, seedOf } from './shuffle';
import { practiceFor, type Drill } from './practice';

/**
 * "Correct the student" (ADR 0029): a student wrote a line of the lesson with one word wrong, and
 * the Learner finds it and puts it right. The line, the right word and the reason are the gap
 * question's own; only which wrong word the student wrote is chosen here, by hand. A wrong option
 * is often right in Arabic with another meaning, so a question that is not listed is never used.
 * Chosen by Jariya and not yet read by a teacher.
 */
export const STUDENT_WROTE: Readonly<Record<string, string>> = {
  'b1-04a.2': 'الْبَيْتُ',
  'b1-05.4': 'الْبَيْتُ',
  'b1-09.2': 'كَبِيرَةٌ',
  'b1-10.1': 'أَبَا',
  'b1-10.2': 'أَبُو',
  'b1-10.5': 'أَخَا',
  'b1-11.2': 'فِيهَا',
  'b1-11.5': 'فِيهِ',
  'b1-14.1': 'أَنَا',
  'b1-14.4': 'بَيْتٌ',
  'b1-17.4': 'هَذَا',
  'b1-23.3': 'مَكَّةِ',
  'b2-01.1': 'الْبَيْتُ',
  'b2-02.4': 'طَوِيلٌ',
  'b2-03.1': 'أَطْوَلٌ',
  'b2-03.4': 'الْمِفْتَاحُ',
  'b2-05.3': 'الدَّرْسُ',
  'b2-06.1': 'أَذَهَبْتَ',
  'b2-07.2': 'ذَهَبْتَ',
  'b2-09.1': 'الطَّالِبَاتَ',
  'b2-09.4': 'الَّذِي',
  'b2-11.3': 'يَقْرَأُ',
  'b2-12.2': 'أَتَفْهَمُ',
  'b2-12.5': 'يَوْمُ',
  'b2-14.4': 'اِجْلِسْ',
  'b2-15.3': 'تَكْتُبْ',
  'b2-16.3': 'سَوْدَاءَ',
  'b2-16.5': 'آخَرَ',
  'b2-17.1': 'أَكْتُبُ',
  'b2-18.1': 'يَخْرُجُونَ',
  'b2-18.2': 'تَكْتُبِينَ',
  'b2-19.2': 'يَذْهَبُ',
  'b2-19.4': 'يَرْجِعُونَ',
  'b2-20.1': 'رَجُلَانِ',
  'b2-20.2': 'رَجُلَيْنِ',
  'b2-21.2': 'يَخْرُجُ',
  'b2-23.1': 'الْمُدَرِّسُونَ',
  'b2-23.2': 'الْمُدَرِّسِينَ',
  'b2-23.5': 'ثَلَاثُونَ',
  'b2-25.1': 'مَرِيضٌ',
  'b2-25.3': 'أَبُوكَ',
  'b2-25.4': 'أَبُوكَ',
  'b2-26.4': 'تَكْتُبُ',
  'b2-27.4': 'يَقُولُ',
  'b2-28.2': 'يَبْكِي',
  'b2-29.5': 'قَطُّ',
  'b2-30.2': 'خَرَجْنَ',
  'b2-30.3': 'يَكْتُبُونَ',
  'b2-31.1': 'كَبِيرٌ',
  'b2-31.2': 'الْجَدِيدِ',
  'b3-01.1': 'الْقَاضِيُ',
  'b3-01.3': 'أَحْمَدٍ',
  'b3-02.3': 'سُؤَالٌ',
  'b3-03.2': 'الرِّسَالَةَ',
  'b3-08.3': 'الْمِفْتَاحُ',
  'b3-09.1': 'بَابَانِ',
  'b3-09.2': 'مُدَرِّسِينَ',
  'b3-10.1': 'مُدَرِّسٌ',
  'b3-11.4': 'خَرَجَ',
  'b3-12.1': 'كُلُّ',
  'b3-15.1': 'أَذْهَبَ',
  'b3-15.3': 'يَرْجِعْ',
  'b3-17.4': 'قَلَمٌ',
  'b3-19.5': 'لَسَهْلًا',
  'b3-21.3': 'الدَّرْسُ',
  'b3-22.5': 'الْمُدَرِّسَ',
  'b3-24.4': 'يَرْجِعُ',
  'b3-25.3': 'أَتَعَلَّمُ',
  'b3-28.1': 'فَهْمٌ',
  'b3-29.1': 'خَوْفٌ',
  'b3-30.1': 'حَلِيبٌ',
  'b3-31.1': 'ضَاحِكٌ',
  'b3-31.2': 'ضَاحِكًا',
  'b3-32.1': 'زَيْدٌ',
  'b3-32.3': 'الْمُدَرِّسُ',
  'b3-34.1': 'زَيْنَبٍ',
  'b3-34.2': 'مَسَاجِدٍ',
};

export interface Correction {
  /** The gap question it is made from. */
  id: string;
  /** What the student wrote, word by word, as written: punctuation stays on its word. */
  words: readonly string[];
  /** Which of them is wrong. */
  wrong: number;
  /** The words to put in its place, the right one among them. */
  options: readonly string[];
  answer: number;
  /** The whole line put right: the gap question's own line, which has a voice clip. */
  right: string;
  /** What the student meant, so there is never a doubt which word is wrong. */
  meant: string;
  why: string;
}

const GAP = /ـ{2,}/;
/** The meaning a gap question gives, between its quotation marks. */
const MEANT = /“(.+)”/;

function correctionOf(d: Drill, wrote: string): Correction | null {
  if (!d.ar || !d.optionsAr) return null;
  const cut = d.ar.trim().split(/\s+/);
  const wrong = cut.findIndex((w) => GAP.test(w));
  const options = d.options.filter((o) => o !== wrote);
  const meant = MEANT.exec(d.prompt)?.[1];
  if (!meant || wrong < 0 || options.length === d.options.length || options.length < 2) return null;
  const right = d.options[d.answer];
  return {
    id: d.id,
    words: cut.map((w, i) => (i === wrong ? w.replace(GAP, wrote) : w)),
    wrong,
    options,
    answer: options.indexOf(right),
    right: d.ar.replace(GAP, right),
    meant,
    why: d.why,
  };
}

/** Every line of a rung that can be corrected, options in the order the question has them. */
export const correctionsOf = (waypointId: string): Correction[] =>
  practiceFor(waypointId).flatMap((d) => {
    const wrote = d.id.startsWith(`${waypointId}.`) ? STUDENT_WROTE[d.id] : undefined;
    const c = wrote === undefined ? null : correctionOf(d, wrote);
    return c ? [c] : [];
  });

/** The one this opening shows: another line on each visit where the rung has more than one. */
export function correctionFor(waypointId: string, visit = 0): Correction | null {
  const all = correctionsOf(waypointId);
  if (all.length === 0) return null;
  const c = all[(seedOf(`${waypointId}.correct`) + visit) % all.length];
  return mixed(c, seedOf(`${c.id}.correct`) + visit);
}
