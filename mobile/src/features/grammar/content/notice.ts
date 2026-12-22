import type { ArEn } from '../chapters';
import { w } from './make';

/** Where in a word its sign sits, counted the way Arabic is read: the start is on the right. */
export type NoticePlace = 'start' | 'middle' | 'end';

/** The signs a word can carry (ADR 0030): its last vowel, the doubled ending, al-, and the feminine ending. */
export type Sign = 'u' | 'a' | 'i' | 'n' | 'al' | 'taa';

/**
 * About three words that share one point, set side by side (ADR 0030). The Learner looks for what
 * they share before any rule is given. Nothing is marked or counted.
 */
export interface Notice {
  words: readonly ArEn[];
  /** Where the shared sign is. */
  place: NoticePlace;
  sign: Sign;
  /** What they share, in plain words, shown once the Learner has looked. */
  shares: string;
  /** Another place where the words are also alike: that answer is true as well, and is told so. */
  also?: Partial<Record<NoticePlace, string>>;
}

/** Only words the same rung, or an earlier one, already teaches. Rungs with no entry have no such page. */
export const NOTICE: Readonly<Record<string, Notice>> = {
  'b1-04a': {
    words: [w('فِي الْبَيْتِ', 'in the house'), w('فِي الْمَسْجِدِ', 'in the mosque'), w('فِي الْمَكْتَبِ', 'in the desk')],
    place: 'end',
    sign: 'i',
    shares: 'Each one ends in ـِ (kasra), the short line under the last letter. It is there because of فِي, “in”.',
    also: { start: 'All three do start with فِي and الْ. Now look at the end as well.' },
  },
  'b1-06': {
    words: [w('سَيَّارَةٌ', 'a car'), w('شَجَرَةٌ', 'a tree'), w('مَدْرَسَةٌ', 'a school')],
    place: 'end',
    sign: 'taa',
    shares: 'Each one ends in ة. Most feminine words end this way.',
  },
};
