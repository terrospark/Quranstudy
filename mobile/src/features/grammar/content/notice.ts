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
  'b1-01': {
    words: [w('بَيْتٌ', 'a house'), w('بَابٌ', 'a door'), w('قَلَمٌ', 'a pen')],
    place: 'end',
    sign: 'n',
    shares: 'Each one ends in ـٌ, the doubled mark, said -un. It does the work of “a”.',
  },
  'b1-03': {
    words: [w('الشَّمْسُ', 'the sun'), w('الْقَمَرُ', 'the moon'), w('الْبَحْرُ', 'the sea')],
    place: 'start',
    sign: 'al',
    shares: 'Each one starts with الْ, “the”.',
    also: { end: 'All three do end in ـُ: with الْ the doubled mark has gone. Now look at the start as well.' },
  },
  'b1-04a': {
    words: [w('فِي الْبَيْتِ', 'in the house'), w('فِي الْمَسْجِدِ', 'in the mosque'), w('فِي الْمَكْتَبِ', 'in the office')],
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
  'b1-08': {
    words: [w('عَلَى الْمَكْتَبِ', 'on the desk'), w('تَحْتَ السَّرِيرِ', 'under the bed'), w('خَلْفَ الْبَابِ', 'behind the door')],
    place: 'end',
    sign: 'i',
    shares: 'Each one ends in ـِ (kasra). The words that say where do this to the word after them, just as فِي does.',
    also: { middle: 'All three do have الْ in the middle. Now look at the end as well.' },
  },
  'b1-16': {
    words: [w('مُسْلِمَاتٌ', 'Muslim women'), w('مُدَرِّسَاتٌ', 'women teachers'), w('طَالِبَاتٌ', 'women students')],
    place: 'end',
    sign: 'n',
    shares: 'Each one ends in ـَاتٌ. This ending makes many out of a word with ة.',
  },
  'b1-22': {
    words: [w('أَحْمَدُ', 'Ahmad'), w('أَحْمَرُ', 'red'), w('أَبْيَضُ', 'white')],
    place: 'end',
    sign: 'u',
    shares: 'Each one ends in a single ـُ although it has no الْ. These words never take the doubled mark.',
    also: { start: 'All three do start with أَ. Now look at the end as well.' },
  },
  'b1-23': {
    words: [w('مِنْ مَكَّةَ', 'from Makkah'), w('لِأَحْمَدَ', 'Ahmad’s'), w('مَعَ فَاطِمَةَ', 'with Fatimah')],
    place: 'end',
    sign: 'a',
    shares: 'Each one ends in ـَ (fatha), where another word would end in ـِ (kasra).',
  },
};
