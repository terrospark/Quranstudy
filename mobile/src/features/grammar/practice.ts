import { ROUTE, waypointById } from './route';

/**
 * Practice drills for the Madinah Route (ADR 0014). They follow the kinds of drill the Madinah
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

type Raw = Omit<Drill, 'id'>;

const meaning = (ar: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt: 'What does this mean?',
  ar,
  options,
  optionsAr: false,
  answer,
  why,
});
const fill = (prompt: string, ar: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt,
  ar,
  options,
  optionsAr: true,
  answer,
  why,
});
const pick = (prompt: string, options: readonly string[], answer: number, why: string): Raw => ({
  prompt,
  options,
  optionsAr: true,
  answer,
  why,
});

const RAW: Record<string, readonly Raw[]> = {
  'b1-01': [
    meaning('هَذَا كِتَابٌ', ['This is a book.', 'That is a book.', 'The book.'], 0, 'هَذَا points at something near: “this”.'),
    pick('Which one says “This is a mountain”?', ['هَذَا جَبَلٌ', 'هَذَا بَيْتٌ', 'هَذَا بَابٌ'], 0, 'جَبَلٌ is “a mountain”.'),
    meaning('أَهَذَا بَابٌ؟', ['Is this a door?', 'This is a door.', 'Where is the door?'], 0, 'أَ at the front turns a sentence into a question.'),
    fill('“What is this?” Fill the gap.', 'ـــ هَذَا؟', ['مَا', 'نَعَمْ', 'لَا'], 0, 'مَا asks “what?” about a thing.'),
    meaning('لَا، هَذَا قَلَمٌ', ['No, this is a pen.', 'Yes, this is a pen.', 'Is this a pen?'], 0, 'لَا is “no”, and نَعَمْ is “yes”.'),
  ],
  'b1-02': [
    meaning('ذَلِكَ جَبَلٌ', ['That is a mountain.', 'This is a mountain.', 'Is that a mountain?'], 0, 'ذَلِكَ points at something far: “that”.'),
    fill('The star is far away. Fill the gap.', 'ـــ نَجْمٌ', ['ذَلِكَ', 'هَذَا'], 0, 'Far away, so ذَلِكَ, “that”.'),
    meaning('مَا ذَلِكَ؟', ['What is that?', 'Who is that?', 'Where is that?'], 0, 'مَا asks “what?” about a thing.'),
    fill('Asking about a person. Fill the gap.', 'ـــ هَذَا؟ هَذَا طَالِبٌ', ['مَنْ', 'مَا'], 0, 'مَنْ asks “who?” about a person. مَا asks about a thing.'),
    meaning('ذَلِكَ رَجُلٌ', ['That is a man.', 'This is a man.', 'That is a boy.'], 0, 'ذَلِكَ is “that”, and رَجُلٌ is “a man”.'),
  ],
  'b1-03': [
    pick('Make كِتَابٌ (“a book”) into “the book”.', ['الْكِتَابُ', 'الْكِتَابٌ', 'كِتَابُ'], 0, 'With al- the word is known, so it drops the -n ending: الْكِتَابُ.'),
    pick('In which word is the l of al- not said?', ['الشَّمْسُ', 'الْقَمَرُ', 'الْكِتَابُ'], 0, 'Before ش the l is not said; the ش is doubled instead: ash-shamsu.'),
    meaning('الْبَحْرُ كَبِيرٌ', ['The sea is big.', 'A big sea.', 'The big sea.'], 0, 'A known word, then a word without al-: a full sentence, “the sea is big”.'),
    pick('In which word is the l of al- said?', ['الْقَلَمُ', 'الشَّمْسُ', 'النَّجْمُ'], 0, 'Before ق the l is said: al-qalamu. Before ش and ن it is not.'),
    meaning('الْبَيْتُ جَدِيدٌ', ['The house is new.', 'The house is old.', 'A new house.'], 0, 'جَدِيدٌ is “new”, and قَدِيمٌ is “old”.'),
  ],
  'b1-04a': [
    meaning('الْكِتَابُ فِي الْبَيْتِ', ['The book is in the house.', 'The house is in the book.', 'The book of the house.'], 0, 'فِي means “in”.'),
    fill('“The pen is in the house.” Fill the gap.', 'الْقَلَمُ فِي ـــ', ['الْبَيْتِ', 'الْبَيْتُ', 'الْبَيْتَ'], 0, 'After فِي a word ends in -i: الْبَيْتِ.'),
    meaning('أَيْنَ الْوَلَدُ؟ هُوَ فِي الْبَيْتِ', ['Where is the boy? He is in the house.', 'Who is the boy? He is in the house.', 'Where is the house? It is with the boy.'], 0, 'أَيْنَ asks “where?”, and هُوَ is “he”.'),
    fill('“Where is the teacher?” Fill the gap.', 'ـــ الْمُدَرِّسُ؟', ['أَيْنَ', 'مَنْ', 'فِي'], 0, 'أَيْنَ asks “where?”.'),
    pick('Which one says “in the mosque”?', ['فِي الْمَسْجِدِ', 'فِي الْمَسْجِدُ', 'فِي مَسْجِدٌ'], 0, 'After فِي the word ends in -i.'),
  ],
  'b1-04b': [
    fill('“I am from Yemen.” Fill the gap.', 'ـــ مِنَ الْيَمَنِ', ['أَنَا', 'هُوَ'], 0, 'أَنَا is “I”.'),
    meaning('أَنَا مِنَ الْمَدِينَةِ', ['I am from the city.', 'He is from the city.', 'I am in the city.'], 0, 'مِنْ means “from”. Before al- it becomes مِنَ.'),
    fill('Said to a man: “You are from India.” Fill the gap.', 'ـــ مِنَ الْهِنْدِ', ['أَنْتَ', 'أَنَا', 'هُوَ'], 0, 'أَنْتَ is “you”, said to a man.'),
    pick('Which one says “from the city”?', ['مِنَ الْمَدِينَةِ', 'مِنَ الْمَدِينَةُ', 'فِي الْمَدِينَةِ'], 0, 'مِنْ is “from”, and the word after it ends in -i.'),
    meaning('مِنْ أَيْنَ أَنْتَ؟', ['Where are you from?', 'Where are you?', 'Who are you?'], 0, 'مِنْ أَيْنَ is “from where?”.'),
  ],
  'b1-05': [
    meaning('كِتَابُ الْوَلَدِ', ['the boy’s book', 'the book is a boy', 'a boy and a book'], 0, 'Two nouns joined: the first has no al-, and the second ends in -i.'),
    pick('Which one says “the teacher’s book”?', ['كِتَابُ الْمُدَرِّسِ', 'الْكِتَابُ الْمُدَرِّسِ', 'كِتَابٌ الْمُدَرِّسِ'], 0, 'The first noun of the pair takes neither al- nor the -n ending.'),
    fill('Calling someone by name. Fill the gap.', 'ـــ مُحَمَّدُ', ['يَا', 'فِي', 'مِنْ'], 0, 'يَا calls someone: “O Muhammad”.'),
    fill('“The key of the house.” Fill the gap.', 'مِفْتَاحُ ـــ', ['الْبَيْتِ', 'الْبَيْتُ', 'الْبَيْتَ'], 0, 'The second noun of the pair ends in -i.'),
    meaning('بَيْتُ الْمُدَرِّسِ فِي الْمَدِينَةِ', ['The teacher’s house is in the city.', 'The teacher is in the house.', 'The city’s teacher is in the house.'], 0, 'بَيْتُ الْمُدَرِّسِ is “the teacher’s house”.'),
  ],
  'b1-06': [
    fill('“This is a tree.” Fill the gap.', 'ـــ شَجَرَةٌ', ['هَذِهِ', 'هَذَا'], 0, 'شَجَرَةٌ ends in ة, so it is feminine and takes هَذِهِ.'),
    meaning('الْقَلَمُ لِلْمُدَرِّسِ', ['The pen belongs to the teacher.', 'The teacher is in the pen.', 'The teacher’s pen is big.'], 0, 'لِ before a word means “for” or “belongs to”.'),
    fill('“This is a boy.” Fill the gap.', 'ـــ وَلَدٌ', ['هَذَا', 'هَذِهِ'], 0, 'وَلَدٌ is masculine, so هَذَا.'),
    fill('“This is a mother.” Fill the gap.', 'ـــ أُمٌّ', ['هَذِهِ', 'هَذَا'], 0, 'أُمٌّ has no ة, but it is feminine, so هَذِهِ.'),
    pick('Which word is feminine?', ['مَدْرَسَةٌ', 'مَسْجِدٌ', 'كِتَابٌ'], 0, 'مَدْرَسَةٌ ends in ة.'),
  ],
  'b1-07': [
    fill('“That is a tree.” Fill the gap.', 'ـــ شَجَرَةٌ', ['تِلْكَ', 'ذَلِكَ'], 0, 'Feminine and far: تِلْكَ.'),
    fill('“That is a mountain.” Fill the gap.', 'ـــ جَبَلٌ', ['ذَلِكَ', 'تِلْكَ'], 0, 'جَبَلٌ is masculine, so ذَلِكَ.'),
    meaning('تِلْكَ الْمَدِينَةُ كَبِيرَةٌ', ['That city is big.', 'This city is big.', 'That is a big city.'], 0, 'تِلْكَ with a word that has al- means “that …”.'),
    fill('“The room is big.” Fill the gap.', 'الْغُرْفَةُ ـــ', ['كَبِيرَةٌ', 'كَبِيرٌ'], 0, 'غُرْفَةٌ is feminine, so the describing word takes ة too.'),
    meaning('هَذَا الْبَيْتُ جَدِيدٌ', ['This house is new.', 'This is a new house.', 'That house is new.'], 0, 'هَذَا before a word with al- means “this …”.'),
  ],
  'b1-08': [
    meaning('الْوَلَدُ خَلْفَ الْبَابِ', ['The boy is behind the door.', 'The boy is in front of the door.', 'The boy is at the door.'], 0, 'خَلْفَ means “behind”, and the word after it ends in -i.'),
    fill('“The pen is under the book.” Fill the gap.', 'الْقَلَمُ ـــ الْكِتَابِ', ['تَحْتَ', 'فِي', 'مِنْ'], 0, 'تَحْتَ means “under”.'),
    meaning('الْكِتَابُ عَلَى الْمَكْتَبِ', ['The book is on the desk.', 'The book is under the desk.', 'The desk is on the book.'], 0, 'عَلَى means “on”.'),
    fill('“The car is in front of the house.” Fill the gap.', 'السَّيَّارَةُ ـــ الْبَيْتِ', ['أَمَامَ', 'خَلْفَ', 'تَحْتَ'], 0, 'أَمَامَ means “in front of”.'),
    pick('Which one says “on the bed”?', ['عَلَى السَّرِيرِ', 'عَلَى السَّرِيرُ', 'عَلَى السَّرِيرَ'], 0, 'The word after عَلَى ends in -i.'),
  ],
  'b1-09': [
    pick('Which one says “the big house”?', ['الْبَيْتُ الْكَبِيرُ', 'الْبَيْتُ كَبِيرٌ', 'بَيْتٌ الْكَبِيرُ'], 0, 'A describing word copies its noun: both have al-. Without al- on the second word it is a sentence, “the house is big”.'),
    fill('“A big house.” Fill the gap.', 'بَيْتٌ ـــ', ['كَبِيرٌ', 'الْكَبِيرُ', 'كَبِيرَةٌ'], 0, 'بَيْتٌ has no al- and is masculine, so كَبِيرٌ.'),
    meaning('الْوَلَدُ الَّذِي فِي الْبَيْتِ', ['the boy who is in the house', 'the boy is in the house', 'the house of the boy'], 0, 'الَّذِي means “who” or “which”.'),
    fill('“The new car.” Fill the gap.', 'السَّيَّارَةُ ـــ', ['الْجَدِيدَةُ', 'الْجَدِيدُ', 'جَدِيدَةٌ'], 0, 'The noun is feminine and has al-, so the describing word is الْجَدِيدَةُ. With جَدِيدَةٌ it would be a sentence: “The car is new.”'),
    fill('“The girl who is in the house.” Fill the gap.', 'الْبِنْتُ ـــ فِي الْبَيْتِ', ['الَّتِي', 'الَّذِي'], 0, 'بِنْتٌ is feminine, so الَّتِي.'),
  ],
  'b1-10': [
    fill('“This is Muhammad’s father.” Fill the gap.', 'هَذَا ـــ مُحَمَّدٍ', ['أَبُو', 'أَبَا', 'أَبِي'], 0, 'أَب joined to a name shows its ending as a long vowel: here أَبُو.'),
    fill('“From Zayd’s father.” Fill the gap.', 'مِنْ ـــ زَيْدٍ', ['أَبِي', 'أَبُو', 'أَبَا'], 0, 'After مِنْ the -i ending: أَبِي.'),
    meaning('عِنْدِي كِتَابٌ', ['I have a book.', 'This is my book.', 'The book is with him.'], 0, 'عِنْدَ with an ending says who has something.'),
    meaning('عِنْدَ الْوَلَدِ قَلَمٌ', ['The boy has a pen.', 'I have a pen.', 'The boy is on the pen.'], 0, 'عِنْدَ before a noun says that it has something.'),
    fill('“This is Bilal’s brother.” Fill the gap.', 'هَذَا ـــ بِلَالٍ', ['أَخُو', 'أَخِي', 'أَخَا'], 0, 'Like أَبُو: joined to a name, أَخ shows a long ending, here أَخُو.'),
  ],
  'b1-11': [
    meaning('كِتَابُهُ', ['his book', 'her book', 'my book'], 0, 'The ending ـهُ means “his”.'),
    pick('Which one says “The boy reads the book”?', ['يَقْرَأُ الْوَلَدُ الْكِتَابَ', 'يَقْرَأُ الْوَلَدُ الْكِتَابُ', 'يَقْرَأُ الْوَلَدُ الْكِتَابِ'], 0, 'The doer ends in -u, the thing the action is done to ends in -a.'),
    meaning('الْوَلَدُ يَكْتُبُ', ['The boy is writing.', 'The boy wrote.', 'Write, boy!'], 0, 'يَـ at the front: an action going on now.'),
    meaning('كِتَابُهَا', ['her book', 'his book', 'your book'], 0, 'The ending ـهَا means “her”.'),
    meaning('يَذْهَبُ الرَّجُلُ إِلَى الْبَيْتِ', ['The man goes to the house.', 'The man is in the house.', 'The man reads in the house.'], 0, 'يَذْهَبُ is “he goes”, and إِلَى is “to”.'),
  ],
  'b1-12': [
    fill('Asking a woman “Who are you?” Fill the gap.', 'مَنْ ـــ؟', ['أَنْتِ', 'أَنْتَ'], 0, 'To a woman, “you” is أَنْتِ, ending in -i.'),
    meaning('كِتَابُكِ', ['your book (said to a woman)', 'your book (said to a man)', 'his book'], 0, 'The ending ـكِ is “your”, said to a woman.'),
    fill('“Which house?” Fill the gap.', 'أَيُّ ـــ؟', ['بَيْتٍ', 'بَيْتٌ', 'بَيْتًا'], 0, 'The word after أَيُّ ends in -i: بَيْتٍ.'),
    fill('Said to a man: “Where are you from?” Fill the gap.', 'مِنْ أَيْنَ ـــ؟', ['أَنْتَ', 'أَنْتِ'], 0, 'To a man, “you” is أَنْتَ, ending in -a.'),
    meaning('أَيْنَ أُخْتُكِ؟', ['Where is your sister? (said to a woman)', 'Where is your sister? (said to a man)', 'Who is your sister?'], 0, 'ـكِ is “your”, said to a woman.'),
  ],
  'b1-13': [
    pick('Make مُدَرِّسٌ (“a teacher”) plural.', ['مُدَرِّسُونَ', 'مُدَرِّسَةٌ', 'مُدَرِّسٌ'], 0, 'The ending -ūna makes many men or a mixed group.'),
    fill('“These are Muslims.” Fill the gap.', 'ـــ مُسْلِمُونَ', ['هَؤُلَاءِ', 'هَذَا'], 0, 'For many people near: هَؤُلَاءِ.'),
    meaning('أُولَئِكَ مُدَرِّسُونَ', ['Those are teachers.', 'These are teachers.', 'That is a teacher.'], 0, 'أُولَئِكَ points at many, far away.'),
    fill('“They are in the house.” Fill the gap.', 'ـــ فِي الْبَيْتِ', ['هُمْ', 'هُوَ', 'أَنَا'], 0, 'هُمْ is “they”.'),
    pick('Which one says “from the Muslims”?', ['مِنَ الْمُسْلِمِينَ', 'مِنَ الْمُسْلِمُونَ'], 0, 'After a word like مِنْ, this plural ends in -īna.'),
  ],
  'b1-14': [
    fill('“We are Muslims.” Fill the gap.', 'ـــ مُسْلِمُونَ', ['نَحْنُ', 'أَنَا', 'هُوَ'], 0, 'نَحْنُ is “we”.'),
    meaning('كِتَابُنَا', ['our book', 'my book', 'their book'], 0, 'The ending ـنَا means “our”.'),
    fill('Said to many people: “Where are you from?” Fill the gap.', 'مِنْ أَيْنَ ـــ؟', ['أَنْتُمْ', 'أَنْتَ', 'نَحْنُ'], 0, 'To many people, “you” is أَنْتُمْ.'),
    meaning('مَسْجِدُنَا كَبِيرٌ', ['Our mosque is big.', 'My mosque is big.', 'His mosque is big.'], 0, 'The ending ـنَا is “our”.'),
    pick('Which one says “our teacher”?', ['مُدَرِّسُنَا', 'مُدَرِّسِي', 'مُدَرِّسُهُ'], 0, 'ـنَا is “our”, ـي is “my”, and ـهُ is “his”.'),
  ],
  'b1-15': [
    meaning('بَعْدَ الصَّلَاةِ', ['after the prayer', 'before the prayer', 'in the prayer'], 0, 'بَعْدَ means “after”.'),
    fill('“Before dawn.” Fill the gap.', 'ـــ الْفَجْرِ', ['قَبْلَ', 'بَعْدَ'], 0, 'قَبْلَ means “before”.'),
    meaning('قَبْلَ الدَّرْسِ', ['before the lesson', 'after the lesson', 'in the lesson'], 0, 'قَبْلَ means “before”.'),
    fill('“They (the women) are in the school.” Fill the gap.', 'ـــ فِي الْمَدْرَسَةِ', ['هُنَّ', 'هُمْ', 'هُوَ'], 0, 'For many women, “they” is هُنَّ.'),
    pick('Which one says “after the lesson”?', ['بَعْدَ الدَّرْسِ', 'بَعْدَ الدَّرْسُ', 'بَعْدَ الدَّرْسَ'], 0, 'The word after بَعْدَ ends in -i.'),
  ],
  'b1-16': [
    pick('Make مُسْلِمَةٌ (“a Muslim woman”) plural.', ['مُسْلِمَاتٌ', 'مُسْلِمُونَ', 'مُسْلِمَةٌ'], 0, 'The ة goes, and -āt is added.'),
    pick('Make شَجَرَةٌ (“a tree”) plural.', ['شَجَرَاتٌ', 'شَجَرَةٌ'], 0, 'The same ending -āt.'),
    meaning('هَؤُلَاءِ مُسْلِمَاتٌ', ['These are Muslim women.', 'These are Muslim men.', 'This is a Muslim woman.'], 0, 'The ending -āt: many women.'),
    pick('Which one says “I saw the women teachers”?', ['رَأَيْتُ الْمُدَرِّسَاتِ', 'رَأَيْتُ الْمُدَرِّسَاتَ'], 0, 'This plural never ends in -a. It takes -i instead.'),
    meaning('الطَّالِبَاتُ فِي الْمَدْرَسَةِ', ['The women students are in the school.', 'The woman student is in the school.', 'The men students are in the school.'], 0, 'طَالِبَاتٌ is “women students”.'),
  ],
  'b1-17': [
    pick('Which word means “books”?', ['كُتُبٌ', 'كِتَابٌ', 'كَاتِبٌ'], 0, 'Many plurals change the inside of the word: كِتَابٌ, كُتُبٌ.'),
    pick('Which word means “houses”?', ['بُيُوتٌ', 'بَيْتٌ', 'بَنَاتٌ'], 0, 'بَيْتٌ, بُيُوتٌ: a broken plural.'),
    pick('Which word means “pens”?', ['أَقْلَامٌ', 'قَلَمٌ', 'أَوْلَادٌ'], 0, 'قَلَمٌ, أَقْلَامٌ.'),
    fill('“These are new books.” Fill the gap.', 'ـــ كُتُبٌ جَدِيدَةٌ', ['هَذِهِ', 'هَذَا', 'هَؤُلَاءِ'], 0, 'The plural of a thing is treated as one feminine thing, so هَذِهِ.'),
    meaning('الرِّجَالُ فِي الْمَسْجِدِ', ['The men are in the mosque.', 'The man is in the mosque.', 'The boys are in the mosque.'], 0, 'رِجَالٌ is the plural of رَجُلٌ.'),
  ],
  'b1-18': [
    pick('Make بَابٌ (“a door”) into “two doors”.', ['بَابَانِ', 'بَابٌ', 'بَابًا'], 0, 'The ending -āni makes two of a thing.'),
    meaning('بِنْتَانِ', ['two girls', 'many girls', 'a girl'], 0, 'The ending -āni: two.'),
    fill('“How many books?” Fill the gap.', 'كَمْ ـــ؟', ['كِتَابًا', 'كُتُبٍ', 'كِتَابَانِ'], 0, 'After كَمْ the word is singular and ends in -an.'),
    pick('Which one says “in two houses”?', ['فِي بَيْتَيْنِ', 'فِي بَيْتَانِ'], 0, 'After a word like فِي, two of a thing ends in -ayni.'),
    meaning('عِنْدِي كِتَابَانِ', ['I have two books.', 'I have a book.', 'I have books.'], 0, 'The ending -āni: two.'),
  ],
  'b1-19': [
    fill('“Three pens.” Fill the gap.', 'ـــ أَقْلَامٍ', ['ثَلَاثَةُ', 'ثَلَاثُ'], 0, 'قَلَمٌ is masculine, so the number takes ة: ثَلَاثَةُ.'),
    meaning('خَمْسَةُ رِجَالٍ', ['five men', 'five women', 'three men'], 0, 'خَمْسَةُ is “five”.'),
    meaning('أَرْبَعَةُ كُتُبٍ', ['four books', 'three books', 'four pens'], 0, 'أَرْبَعَةُ is “four”, and كُتُبٌ is “books”.'),
    pick('Which one says “five houses”?', ['خَمْسَةُ بُيُوتٍ', 'خَمْسَةُ بَيْتٍ', 'خَمْسَةُ بُيُوتٌ'], 0, 'The thing counted is plural and ends in -i.'),
    fill('“Ten men.” Fill the gap.', 'ـــ رِجَالٍ', ['عَشَرَةُ', 'ثَلَاثَةُ', 'خَمْسَةُ'], 0, 'عَشَرَةُ is “ten”.'),
  ],
  'b1-20': [
    fill('“Three trees.” Fill the gap.', 'ـــ شَجَرَاتٍ', ['ثَلَاثُ', 'ثَلَاثَةُ'], 0, 'شَجَرَةٌ is feminine, so the number has no ة: ثَلَاثُ.'),
    meaning('أَرْبَعُ مُدَرِّسَاتٍ', ['four women teachers', 'four men teachers', 'five women teachers'], 0, 'أَرْبَعُ is “four”; -āt shows the teachers are women.'),
    fill('“Ten cars.” Fill the gap.', 'ـــ سَيَّارَاتٍ', ['عَشْرُ', 'عَشَرَةُ'], 0, 'With a feminine thing, ten is عَشْرُ.'),
    meaning('خَمْسُ بَنَاتٍ', ['five girls', 'five boys', 'four girls'], 0, 'خَمْسُ is “five”, and بَنَاتٌ is “girls”.'),
    pick('Which one says “four men”?', ['أَرْبَعَةُ رِجَالٍ', 'أَرْبَعُ رِجَالٍ'], 0, 'رَجُلٌ is masculine, so the number takes ة.'),
  ],
  'b1-22': [
    fill('“This is Ahmad.” Fill the gap.', 'هَذَا ـــ', ['أَحْمَدُ', 'أَحْمَدٌ'], 0, 'A name like أَحْمَدُ never takes the -n ending.'),
    pick('Which one is written the right way?', ['فَاطِمَةُ', 'فَاطِمَةٌ'], 0, 'A woman’s name never takes the -n ending.'),
    meaning('عُمَرُ فِي الْمَسْجِدِ', ['Umar is in the mosque.', 'Umar is from the mosque.', 'Ahmad is in the mosque.'], 0, 'عُمَرُ is a name, so it has no -n ending.'),
    pick('Which one says “mosques”?', ['مَسَاجِدُ', 'مَسَاجِدٌ'], 0, 'Plurals shaped like مَسَاجِدُ never take the -n ending.'),
    meaning('هَذِهِ فَاطِمَةُ', ['This is Fatimah.', 'That is Fatimah.', 'Where is Fatimah?'], 0, 'هَذِهِ, because Fatimah is a woman.'),
  ],
  'b1-23': [
    pick('Which one says “The book belongs to Fāṭimah”?', ['الْكِتَابُ لِفَاطِمَةَ', 'الْكِتَابُ لِفَاطِمَةٍ', 'الْكِتَابُ لِفَاطِمَةِ'], 0, 'After لِ, a name like فَاطِمَةُ ends in -a, not -i.'),
    pick('Which one says “in the mosques”?', ['فِي الْمَسَاجِدِ', 'فِي الْمَسَاجِدَ'], 0, 'With al-, these words take the -i ending again.'),
    fill('“I am from Makkah.” Fill the gap.', 'أَنَا مِنْ ـــ', ['مَكَّةَ', 'مَكَّةٍ', 'مَكَّةِ'], 0, 'After مِنْ, a name like مَكَّةُ ends in -a, not -i.'),
    fill('“The book is Ahmad’s.” Fill the gap.', 'الْكِتَابُ ـــ', ['لِأَحْمَدَ', 'لِأَحْمَدٍ', 'لِأَحْمَدِ'], 0, 'After لِ, a name like أَحْمَدُ ends in -a.'),
    meaning('جَلَسَ أَحْمَدُ مَعَ عُمَرَ', ['Ahmad sat with Umar.', 'Umar sat with Ahmad.', 'Ahmad is from Umar.'], 0, 'مَعَ means “with”. The name after it ends in -a.'),
  ],
};

/** Shuffle options deterministically per drill, so the right answer is not always first. */
function placed(raw: Raw, id: string): Drill {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = raw.options.length;
  const shift = h % n;
  const options = raw.options.map((_, i) => raw.options[(i + shift) % n]);
  const answer = (raw.answer - shift + n) % n;
  return { ...raw, id, options, answer };
}

export const PRACTICE: Record<string, readonly Drill[]> = Object.fromEntries(
  Object.entries(RAW).map(([wpId, drills]) => [wpId, drills.map((d, i) => placed(d, `${wpId}.${i + 1}`))]),
);

/** How many chapters back the two look-back questions at the end of a chapter reach. */
const LOOK_BACK = [1, 4] as const;

/**
 * A chapter's questions: its own, then one from the chapter before and one from four chapters
 * back, so an older point is met again after a short gap and a longer one. The look-back chapter
 * (Lesson 21) asks the first question of each earlier chapter instead.
 */
export const practiceFor = (waypointId: string): readonly Drill[] => {
  const w = waypointById(waypointId);
  if (!w) return PRACTICE[waypointId] ?? [];
  const at = ROUTE.indexOf(w);
  if (w.review)
    return ROUTE.slice(0, at)
      .map((earlier) => PRACTICE[earlier.id]?.[0])
      .filter((d): d is Drill => d !== undefined);
  const own = PRACTICE[waypointId] ?? [];
  const taught = ROUTE.slice(0, at).filter((earlier) => (PRACTICE[earlier.id]?.length ?? 0) > 0);
  const older = LOOK_BACK.flatMap((back) => {
    const from = taught[taught.length - back];
    const theirs = from ? PRACTICE[from.id] : undefined;
    // Not the first question: the look-back chapter asks that one.
    return theirs ? [theirs[1 + ((at + back) % (theirs.length - 1))]] : [];
  });
  return [...own, ...older];
};
