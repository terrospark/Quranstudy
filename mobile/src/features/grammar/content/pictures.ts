import type { PictureName } from '../pictures';

/** One picture, and how it is shown: how many, where, and how large beside the others. */
export interface PictureUse {
  name: PictureName;
  /** Drawn this many times; one when absent. */
  count?: number;
  /** Near for “this”, far for “that”. */
  place?: 'near' | 'far';
  /** Big for “big”, small for “small”. */
  size?: 'big' | 'small';
}

/**
 * Which picture shows an Arabic word or line of the lessons (ADR 0030), by its exact text. A word
 * with no entry is one no picture shows honestly (a question word, a name, a country, “beautiful”): its
 * card opens with the meaning already written. A man's name never gets a drawing of a person.
 */
const PICTURES: Readonly<Record<string, PictureUse>> = {
  // b1-01
  'هَذَا': { name: 'near' },
  'بَيْتٌ': { name: 'house' },
  'بَابٌ': { name: 'door' },
  'كِتَابٌ': { name: 'book' },
  'قَلَمٌ': { name: 'pen' },
  'جَبَلٌ': { name: 'mountain' },
  'رَجُلٌ': { name: 'man' },
  'وَلَدٌ': { name: 'boy' },
  'طَالِبٌ': { name: 'student' },
  'هَذَا كِتَابٌ.': { name: 'book' },
  'مَا هَذَا؟ هَذَا قَلَمٌ.': { name: 'pen' },
  'أَهَذَا بَابٌ؟ نَعَمْ، هَذَا بَابٌ.': { name: 'door' },
  'أَهَذَا جَبَلٌ؟ لَا، هَذَا بَيْتٌ.': { name: 'house' },
  'مَنْ هَذَا؟ هَذَا طَالِبٌ.': { name: 'student' },
  'أَهَذَا رَجُلٌ؟ لَا، هَذَا وَلَدٌ.': { name: 'boy' },
  // b1-02
  'مَنْ ذَلِكَ؟ ذَلِكَ طَالِبٌ.': { name: 'student', place: 'far' },
  'ذَلِكَ': { name: 'far' },
  'نَجْمٌ': { name: 'star' },
  'قَمَرٌ': { name: 'moon' },
  'ذَلِكَ نَجْمٌ.': { name: 'star', place: 'far' },
  'مَا ذَلِكَ؟ ذَلِكَ قَمَرٌ.': { name: 'moon', place: 'far' },
  'أَذَلِكَ رَجُلٌ؟ لَا، ذَلِكَ وَلَدٌ.': { name: 'boy', place: 'far' },
  // b1-03
  'الشَّمْسُ': { name: 'sun' },
  'الْقَمَرُ': { name: 'moon' },
  'كَبِيرٌ': { name: 'big' },
  'صَغِيرٌ': { name: 'small' },
  'جَدِيدٌ': { name: 'newJar' },
  'قَدِيمٌ': { name: 'oldJar' },
  'بَارِدٌ': { name: 'cold' },
  'الْمَاءُ': { name: 'water' },
  'الْبَحْرُ': { name: 'sea' },
  'الْبَحْرُ كَبِيرٌ.': { name: 'sea' },
  'الْمَاءُ بَارِدٌ.': { name: 'cold' },
  // b1-04a
  'هِيَ': { name: 'she' },
  'طَالِبَةٌ': { name: 'studentGirl' },
  'ذَهَبَ': { name: 'walking' },
  'مَنْ هِيَ؟ هِيَ طَالِبَةٌ.': { name: 'studentGirl' },
  'هُوَ': { name: 'he' },
  'فِي': { name: 'inside' },
  'الْمُدَرِّسُ': { name: 'teacher' },
  'الْمَسْجِدُ': { name: 'mosque' },
  'أَيْنَ الْمُدَرِّسُ؟ هُوَ فِي الْمَسْجِدِ.': { name: 'mosque' },
  // b1-04b
  'إِلَى': { name: 'goingTo' },
  'خَرَجَ': { name: 'goingOut' },
  'ذَهَبَ الْمُدَرِّسُ إِلَى الْمَدِينَةِ.': { name: 'city' },
  'خَرَجَ الْوَلَدُ مِنَ الْبَيْتِ.': { name: 'goingOut' },
  'مِنْ': { name: 'comingFrom' },
  'الْمَدِينَةُ': { name: 'city' },
  'أَنَا مِنَ الْمَدِينَةِ.': { name: 'city' },
  // b1-05
  'يَا': { name: 'calling' },
  'مِفْتَاحٌ': { name: 'key' },
  'هَذَا بَيْتُ الْمُدَرِّسِ.': { name: 'house' },
  'مِفْتَاحُ الْبَابِ فِي الْبَيْتِ.': { name: 'key' },
  // b1-06
  'أَيْنَ السَّيَّارَةُ؟ هِيَ فِي الْمَدِينَةِ.': { name: 'car' },
  'سَيَّارَةٌ': { name: 'car' },
  'شَجَرَةٌ': { name: 'tree' },
  'مَدْرَسَةٌ': { name: 'school' },
  'بِنْتٌ': { name: 'girl' },
  'أُمٌّ': { name: 'mother' },
  'هَذِهِ سَيَّارَةٌ.': { name: 'car' },
  'هَذِهِ بِنْتٌ، وَهَذَا وَلَدٌ.': { name: 'girlAndBoy' },
  // b1-07
  'تِلْكَ مَدْرَسَةٌ. هِيَ كَبِيرَةٌ.': { name: 'school', place: 'far' },
  'هَذِهِ غُرْفَةٌ. هِيَ جَمِيلَةٌ.': { name: 'room' },
  'غُرْفَةٌ': { name: 'room' },
  'تِلْكَ شَجَرَةٌ.': { name: 'tree', place: 'far' },
  // b1-08
  'مَكْتَبٌ': { name: 'desk' },
  'هَذِهِ الْغُرْفَةُ جَمِيلَةٌ.': { name: 'room' },
  'تِلْكَ الْمَدِينَةُ كَبِيرَةٌ.': { name: 'city', place: 'far' },
  'عَلَى': { name: 'on' },
  'تَحْتَ': { name: 'under' },
  'خَلْفَ': { name: 'behind' },
  'أَمَامَ': { name: 'inFront' },
  'جَلَسَ': { name: 'sitting' },
  'السَّرِيرُ': { name: 'bed' },
  'الْكِتَابُ عَلَى الْمَكْتَبِ.': { name: 'bookOnDesk' },
  // b1-09
  'عِنْدَ الْمُدَرِّسِ سَيَّارَةٌ جَدِيدَةٌ.': { name: 'car' },
  'عِنْدِي كِتَابٌ جَدِيدٌ.': { name: 'book' },
  'طَوِيلٌ': { name: 'tall' },
  'قَصِيرٌ': { name: 'short' },
  'هَذَا بَيْتٌ جَمِيلٌ.': { name: 'house' },
  // b1-10
  'أَبٌ': { name: 'father' },
  // b1-12
  'السَّيَّارَةُ الَّتِي أَمَامَ الْبَابِ جَدِيدَةٌ.': { name: 'car' },
  // b1-13
  'طُلَّابٌ': { name: 'student', count: 3 },
  'أَوْلَادٌ': { name: 'boy', count: 3 },
  'هُنَّ': { name: 'theyWomen' },
  'هَؤُلَاءِ طُلَّابٌ.': { name: 'student', count: 3 },
  'هُمْ': { name: 'they' },
  'هَؤُلَاءِ مُدَرِّسُونَ.': { name: 'teacher', count: 3 },
  'هُمْ فِي الْمَسْجِدِ.': { name: 'mosque' },
  // b1-14
  'أَيُّ قَلَمٍ هَذَا؟': { name: 'pen', count: 3 },
  'هَذَا بَيْتُنَا.': { name: 'house' },
  // b1-15
  'الصَّلَاةُ': { name: 'praying' },
  'الْفَجْرُ': { name: 'dawn' },
  // b1-16
  'مُدَرِّسَاتٌ': { name: 'teacherWoman', count: 3 },
  'طَالِبَاتٌ': { name: 'studentGirl', count: 3 },
  'سَيَّارَاتٌ': { name: 'car', count: 3 },
  'هَؤُلَاءِ طَالِبَاتٌ.': { name: 'studentGirl', count: 3 },
  // b1-17
  'تِلْكَ مَسَاجِدُ كَبِيرَةٌ.': { name: 'mosque', count: 3, place: 'far' },
  'كُتُبٌ': { name: 'book', count: 3 },
  'بُيُوتٌ': { name: 'house', count: 3 },
  'أَقْلَامٌ': { name: 'pen', count: 3 },
  'رِجَالٌ': { name: 'man', count: 3 },
  'مَسَاجِدُ': { name: 'mosque', count: 3 },
  'هَذِهِ بُيُوتٌ جَدِيدَةٌ.': { name: 'house', count: 3 },
  // b1-18
  'كِتَابَانِ': { name: 'book', count: 2 },
  'بَابَانِ': { name: 'door', count: 2 },
  'بِنْتَانِ': { name: 'girl', count: 2 },
  'عِنْدِي قَلَمَانِ.': { name: 'pen', count: 2 },
  'فِي الْمَسْجِدِ رَجُلَانِ.': { name: 'man', count: 2 },
  // b1-19, counted in pens, a masculine word
  'ثَلَاثَةٌ': { name: 'pen', count: 3 },
  'أَرْبَعَةٌ': { name: 'pen', count: 4 },
  'خَمْسَةٌ': { name: 'pen', count: 5 },
  'سِتَّةٌ': { name: 'pen', count: 6 },
  'سَبْعَةٌ': { name: 'pen', count: 7 },
  'ثَمَانِيَةٌ': { name: 'pen', count: 8 },
  'تِسْعَةٌ': { name: 'pen', count: 9 },
  'عَشَرَةٌ': { name: 'pen', count: 10 },
  'عِنْدِي ثَلَاثَةُ أَقْلَامٍ.': { name: 'pen', count: 3 },
  'فِي الْبَيْتِ خَمْسَةُ أَوْلَادٍ.': { name: 'boy', count: 5 },
  'فِي الْمَدِينَةِ عَشَرَةُ بُيُوتٍ.': { name: 'house', count: 10 },
  // b1-20, counted in cars, a feminine word
  'ثَلَاثُ': { name: 'car', count: 3 },
  'أَرْبَعُ': { name: 'car', count: 4 },
  'خَمْسُ': { name: 'car', count: 5 },
  'سِتُّ': { name: 'car', count: 6 },
  'سَبْعُ': { name: 'car', count: 7 },
  'ثَمَانِي': { name: 'car', count: 8 },
  'تِسْعُ': { name: 'car', count: 9 },
  'عَشْرُ': { name: 'car', count: 10 },
  'بَنَاتٌ': { name: 'girl', count: 3 },
  'فِي الْمَدْرَسَةِ خَمْسُ مُدَرِّسَاتٍ.': { name: 'teacherWoman', count: 5 },
  'فِي الْبَيْتِ ثَلَاثُ أَخَوَاتٍ.': { name: 'girl', count: 3 },
  'أَمَامَ الْبَيْتِ أَرْبَعُ سَيَّارَاتٍ.': { name: 'car', count: 4 },
  // b1-21, the passage
  'هَذَا بَيْتُنَا، وَهَذِهِ غُرْفَةُ أَبِي.': { name: 'house' },
  'ذَهَبَ أَبِي إِلَى الْمَسْجِدِ قَبْلَ الْفَجْرِ.': { name: 'dawn' },
  // b1-22
  'مَكَّةُ': { name: 'makkah' },
};

const BY_TEXT = new Map(Object.entries(PICTURES).map(([ar, use]) => [ar.normalize('NFC'), use]));

export const pictureFor = (ar: string): PictureUse | null => BY_TEXT.get(ar.normalize('NFC').trim()) ?? null;

/**
 * The picture a question ends on, by question id, chosen by hand from what its whole sentence says. Never
 * worked out from its words: “three trees” would find the cars that teach “three”.
 */
const ANSWERS: Readonly<Record<string, PictureUse>> = {
  'b1-01.1': { name: 'book' },
  'b1-01.3': { name: 'door' },
  'b1-01.5': { name: 'pen' },
  'b1-02.1': { name: 'mountain', place: 'far' },
  'b1-02.2': { name: 'star', place: 'far' },
  'b1-03.3': { name: 'sea' },
  'b1-03.5': { name: 'house' },
  'b1-06.1': { name: 'tree' },
  'b1-06.4': { name: 'mother' },
  'b1-07.1': { name: 'tree', place: 'far' },
  'b1-07.2': { name: 'mountain', place: 'far' },
  'b1-08.4': { name: 'car' },
  'b1-09.2': { name: 'house', size: 'big' },
  'b1-09.4': { name: 'pen' },
  'b1-17.4': { name: 'book', count: 3 },
  'b1-18.5': { name: 'book', count: 2 },
  'b1-20.1': { name: 'tree', count: 3 },
  'b1-20.2': { name: 'teacherWoman', count: 4 },
  'b1-20.3': { name: 'car', count: 10 },
  'b1-20.4': { name: 'girl', count: 5 },
  'b2-01.1': { name: 'house' },
  'b2-01.2': { name: 'studentGirl' },
  'b2-04.2': { name: 'mosque' },
  'b2-05.3': { name: 'teacher' },
  'b2-07.1': { name: 'mosque' },
  'b2-09.2': { name: 'teacher' },
  'b2-11.1': { name: 'mosque' },
  'b2-15.5': { name: 'boy' },
  'b2-18.3': { name: 'moon' },
  'b2-20.2': { name: 'man', count: 2 },
  'b2-31.2': { name: 'car' },
  'b3-02.4': { name: 'car' },
  'b3-06.4': { name: 'house' },
  'b3-11.3': { name: 'house', size: 'big' },
  'b3-19.4': { name: 'teacher' },
  'b3-23.1': { name: 'mosque' },
  'b3-23.3': { name: 'teacher' },
  'b3-31.1': { name: 'teacher' },
  'b3-34.2': { name: 'mosque', count: 3 },
  'b3-34.3': { name: 'mosque', count: 3 },
};

/** The picture shown once a question is answered: its own, or the one its finished sentence already has. */
export const answerPicture = (drillId: string, line: string | undefined): PictureUse | null =>
  ANSWERS[drillId] ?? (line ? pictureFor(line) : null);

/** Every question with a picture of its own, for the test that holds this list to the lessons. */
export const answeredIds = (): string[] => Object.keys(ANSWERS);

/** Every text that has a picture, for the test that holds this list to the lessons. */
export const picturedTexts = (): string[] => [...BY_TEXT.keys()];

/**
 * The picture that stands for a rung, on its cover and wherever the ladder lists it. On the Ground it is a
 * thing whose Arabic name holds one of the letters taught; in Levels 2 and 3 it is only the rung's
 * companion, never a claim about what a word means.
 */
const COVERS: Readonly<Record<string, PictureUse>> = {
  'g-01': { name: 'door' },
  'g-02': { name: 'mountain' },
  'g-03': { name: 'sun' },
  'g-04': { name: 'moon' },
  'g-05': { name: 'book' },
  'g-06': { name: 'pen' },
  'g-07': { name: 'house' },
  'g-08': { name: 'teacher' },
  'g-09': { name: 'sea' },
  'g-10': { name: 'star' },
  'b1-01': { name: 'house' },
  'b1-02': { name: 'moon' },
  'b1-03': { name: 'sun' },
  'b1-04a': { name: 'mosque' },
  'b1-04b': { name: 'city' },
  'b1-05': { name: 'key' },
  'b1-06': { name: 'tree' },
  'b1-07': { name: 'room' },
  'b1-08': { name: 'on' },
  'b1-09': { name: 'tall' },
  'b1-10': { name: 'father' },
  'b1-11': { name: 'pen' },
  'b1-12': { name: 'girl' },
  'b1-13': { name: 'they' },
  'b1-14': { name: 'school' },
  'b1-15': { name: 'dawn' },
  'b1-16': { name: 'studentGirl' },
  'b1-17': { name: 'book', count: 3 },
  'b1-18': { name: 'door', count: 2 },
  'b1-19': { name: 'pen', count: 5 },
  'b1-20': { name: 'car', count: 4 },
  'b1-21': { name: 'book' },
  'b1-22': { name: 'makkah' },
  'b1-23': { name: 'comingFrom' },
  'b2-01': { name: 'star' },
  'b2-02': { name: 'man' },
  'b2-03': { name: 'big' },
  'b2-04': { name: 'walking' },
  'b2-05': { name: 'student' },
  'b2-06': { name: 'calling' },
  'b2-07': { name: 'goingTo' },
  'b2-08': { name: 'book' },
  'b2-09': { name: 'she' },
  'b2-10': { name: 'pen' },
  'b2-11': { name: 'bookOnDesk' },
  'b2-12': { name: 'dawn' },
  'b2-13': { name: 'school' },
  'b2-14': { name: 'teacher' },
  'b2-15': { name: 'far' },
  'b2-16': { name: 'city' },
  'b2-17': { name: 'goingTo' },
  'b2-18': { name: 'near' },
  'b2-19': { name: 'mountain' },
  'b2-20': { name: 'boy' },
  'b2-21': { name: 'bed' },
  'b2-22': { name: 'room' },
  'b2-23': { name: 'studentGirl' },
  'b2-24': { name: 'car' },
  'b2-25': { name: 'father' },
  'b2-26': { name: 'inFront' },
  'b2-27': { name: 'key' },
  'b2-28': { name: 'tree' },
  'b2-29': { name: 'newJar' },
  'b2-30': { name: 'girlAndBoy' },
  'b2-31': { name: 'mosque' },
  'b3-01': { name: 'behind' },
  'b3-02': { name: 'walking' },
  'b3-03': { name: 'door' },
  'b3-04': { name: 'boy' },
  'b3-05': { name: 'big' },
  'b3-06': { name: 'mosque' },
  'b3-07': { name: 'pen' },
  'b3-08': { name: 'calling' },
  'b3-09': { name: 'oldJar' },
  'b3-10': { name: 'house' },
  'b3-11': { name: 'bookOnDesk' },
  'b3-12': { name: 'dawn' },
  'b3-13': { name: 'they' },
  'b3-14': { name: 'moon' },
  'b3-15': { name: 'key' },
  'b3-16': { name: 'teacher' },
  'b3-17': { name: 'goingOut' },
  'b3-18': { name: 'star' },
  'b3-19': { name: 'near' },
  'b3-20': { name: 'student' },
  'b3-21': { name: 'theyWomen' },
  'b3-22': { name: 'oldJar' },
  'b3-23': { name: 'sitting' },
  'b3-24': { name: 'tree' },
  'b3-25': { name: 'praying' },
  'b3-26': { name: 'mountain' },
  'b3-27': { name: 'he' },
  'b3-28': { name: 'book' },
  'b3-29': { name: 'water' },
  'b3-30': { name: 'inside' },
  'b3-31': { name: 'sitting' },
  'b3-32': { name: 'small' },
  'b3-33': { name: 'sun' },
  'b3-34': { name: 'short' },
};

export const coverPicture = (waypointId: string): PictureUse | null => COVERS[waypointId] ?? null;
