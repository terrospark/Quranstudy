/**
 * The chapters of the Madinah Route (ADR 0015). Each chapter follows one lesson of Book 1 of
 * Dr. V. Abdur Rahim's Madinah Arabic course: the same point, in the same order. Everything here
 * (explanation, words, example sentences) is written fresh for Jariya. Nothing is copied from the book.
 *
 * This is plain Arabic for learning the language, NOT Quran. It is shown in the Arabic UI font and
 * always labelled "not from the Quran". No Quran text may be typed here.
 */
export interface ArEn {
  ar: string;
  en: string;
}

export interface Chapter {
  /** The waypoint id in route.ts. */
  id: string;
  /** The explanation, one short paragraph each. */
  teach: readonly string[];
  words: readonly ArEn[];
  examples: readonly ArEn[];
}

const w = (ar: string, en: string): ArEn => ({ ar, en });

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'b1-01',
    teach: [
      'هَذَا (hādhā) means “this”. Point at something near you, say هَذَا, then name it: هَذَا بَيْتٌ, “This is a house.” Arabic needs no word for “is” here.',
      'The ending -un on بَيْتٌ (baytun) means “a”: “a house”.',
      'To ask “What is this?” say مَا هَذَا؟ To ask a yes-or-no question, put أَ (a-) in front: أَهَذَا بَيْتٌ؟ “Is this a house?” Answer نَعَمْ “yes” or لَا “no”.',
    ],
    words: [
      w('هَذَا', 'this'),
      w('مَا', 'what?'),
      w('نَعَمْ', 'yes'),
      w('لَا', 'no'),
      w('بَيْتٌ', 'a house'),
      w('بَابٌ', 'a door'),
      w('كِتَابٌ', 'a book'),
      w('قَلَمٌ', 'a pen'),
      w('جَبَلٌ', 'a mountain'),
    ],
    examples: [
      w('هَذَا كِتَابٌ.', 'This is a book.'),
      w('مَا هَذَا؟ هَذَا قَلَمٌ.', 'What is this? This is a pen.'),
      w('أَهَذَا بَابٌ؟ نَعَمْ، هَذَا بَابٌ.', 'Is this a door? Yes, this is a door.'),
      w('أَهَذَا جَبَلٌ؟ لَا، هَذَا بَيْتٌ.', 'Is this a mountain? No, this is a house.'),
    ],
  },
  {
    id: 'b1-02',
    teach: [
      'ذَلِكَ (dhālika) means “that”: something further away. ذَلِكَ نَجْمٌ, “That is a star.”',
      'مَا asks “what?” about things. For people, ask مَنْ (man), “who?”: مَنْ هَذَا؟ “Who is this?”',
    ],
    words: [
      w('ذَلِكَ', 'that'),
      w('مَنْ', 'who?'),
      w('نَجْمٌ', 'a star'),
      w('قَمَرٌ', 'a moon'),
      w('رَجُلٌ', 'a man'),
      w('وَلَدٌ', 'a boy'),
      w('طَالِبٌ', 'a student'),
    ],
    examples: [
      w('ذَلِكَ نَجْمٌ.', 'That is a star.'),
      w('مَا ذَلِكَ؟ ذَلِكَ قَمَرٌ.', 'What is that? That is a moon.'),
      w('مَنْ هَذَا؟ هَذَا طَالِبٌ.', 'Who is this? This is a student.'),
      w('أَذَلِكَ رَجُلٌ؟ لَا، ذَلِكَ وَلَدٌ.', 'Is that a man? No, that is a boy.'),
    ],
  },
  {
    id: 'b1-03',
    teach: [
      'Put الْ (al-) in front of a word to make it known: كِتَابٌ “a book”, الْكِتَابُ “the book”. With al- the -n goes: kitābun becomes al-kitābu.',
      'Before some letters the l of al- is not said, and the next letter is doubled: الشَّمْسُ is ash-shamsu. Before the others it is said: الْقَمَرُ is al-qamaru.',
      'A known word, then a describing word without al-, makes a sentence: الْبَيْتُ كَبِيرٌ, “The house is big.”',
    ],
    words: [
      w('الشَّمْسُ', 'the sun'),
      w('الْقَمَرُ', 'the moon'),
      w('كَبِيرٌ', 'big'),
      w('صَغِيرٌ', 'small'),
      w('جَدِيدٌ', 'new'),
      w('قَدِيمٌ', 'old'),
      w('بَارِدٌ', 'cold'),
      w('الْمَاءُ', 'the water'),
      w('الْبَحْرُ', 'the sea'),
    ],
    examples: [
      w('الْبَحْرُ كَبِيرٌ.', 'The sea is big.'),
      w('الْقَلَمُ جَدِيدٌ.', 'The pen is new.'),
      w('الْبَابُ قَدِيمٌ.', 'The door is old.'),
      w('الْمَاءُ بَارِدٌ.', 'The water is cold.'),
    ],
  },
  {
    id: 'b1-04a',
    teach: [
      'هُوَ (huwa) means “he”, and also “it” for a masculine thing.',
      'فِي (fī) means “in”. A word after فِي ends in -i: الْبَيْتُ becomes فِي الْبَيْتِ, “in the house”.',
      'أَيْنَ (ayna) asks “where?”: أَيْنَ الْوَلَدُ؟ “Where is the boy?”',
    ],
    words: [
      w('هُوَ', 'he, it'),
      w('فِي', 'in'),
      w('أَيْنَ', 'where?'),
      w('الْمُدَرِّسُ', 'the teacher'),
      w('الْمَسْجِدُ', 'the mosque'),
      w('الْمَكْتَبُ', 'the desk'),
    ],
    examples: [
      w('أَيْنَ الْمُدَرِّسُ؟ هُوَ فِي الْمَسْجِدِ.', 'Where is the teacher? He is in the mosque.'),
      w('الْكِتَابُ فِي الْبَيْتِ.', 'The book is in the house.'),
      w('أَيْنَ الْقَلَمُ؟ هُوَ فِي الْمَكْتَبِ.', 'Where is the pen? It is in the desk.'),
    ],
  },
  {
    id: 'b1-04b',
    teach: [
      'أَنَا (anā) means “I”. أَنْتَ (anta) means “you”, said to a man.',
      'مِنْ (min) means “from”. Before al- it is said mina: مِنَ الْمَدِينَةِ, “from the city”. Like فِي, the word after it ends in -i.',
    ],
    words: [
      w('أَنَا', 'I'),
      w('أَنْتَ', 'you (a man)'),
      w('مِنْ', 'from'),
      w('الْمَدِينَةُ', 'the city'),
      w('الْهِنْدُ', 'India'),
      w('الصِّينُ', 'China'),
      w('الْيَمَنُ', 'Yemen'),
    ],
    examples: [
      w('مِنْ أَيْنَ أَنْتَ؟ أَنَا مِنَ الْهِنْدِ.', 'Where are you from? I am from India.'),
      w('أَنَا مِنَ الْمَدِينَةِ.', 'I am from the city.'),
      w('أَأَنْتَ مِنَ الصِّينِ؟ نَعَمْ.', 'Are you from China? Yes.'),
    ],
  },
  {
    id: 'b1-05',
    teach: [
      'Two nouns can be joined to say “the … of …”: كِتَابُ الْوَلَدِ, “the boy’s book”. The first noun takes neither al- nor -n. The second ends in -i.',
      'In the middle of speech, the a- of al- is not said: بَيْتُ الْمُدَرِّسِ is baytu l-mudarrisi.',
      'يَا (yā) calls someone: يَا مُحَمَّدُ, “O Muhammad”.',
    ],
    words: [
      w('يَا', 'O (calling someone)'),
      w('اسْمٌ', 'a name'),
      w('مِفْتَاحٌ', 'a key'),
      w('بَيْتُ', 'the house of'),
      w('كِتَابُ', 'the book of'),
    ],
    examples: [
      w('هَذَا بَيْتُ الْمُدَرِّسِ.', 'This is the teacher’s house.'),
      w('مِفْتَاحُ الْبَابِ فِي الْبَيْتِ.', 'The key of the door is in the house.'),
      w('يَا مُحَمَّدُ، أَيْنَ الْكِتَابُ؟', 'Muhammad, where is the book?'),
    ],
  },
  {
    id: 'b1-06',
    teach: [
      'Arabic words are masculine or feminine. Most feminine words end in ة (-a): سَيَّارَةٌ “a car”. For a feminine thing, “this” is هَذِهِ (hādhihi): هَذِهِ سَيَّارَةٌ.',
      'A few words are feminine without ة, such as بِنْتٌ “a girl” and أُمٌّ “a mother”.',
      'لِ (li-) at the front of a word means “for” or “belongs to”. With al- it becomes لِلْ: الْقَلَمُ لِلْمُدَرِّسِ, “The pen is the teacher’s.”',
    ],
    words: [
      w('هَذِهِ', 'this (feminine)'),
      w('لِ', 'for, belongs to'),
      w('سَيَّارَةٌ', 'a car'),
      w('شَجَرَةٌ', 'a tree'),
      w('مَدْرَسَةٌ', 'a school'),
      w('بِنْتٌ', 'a girl'),
      w('أُمٌّ', 'a mother'),
    ],
    examples: [
      w('هَذِهِ سَيَّارَةٌ.', 'This is a car.'),
      w('هَذِهِ بِنْتٌ، وَهَذَا وَلَدٌ.', 'This is a girl, and this is a boy.'),
      w('الْكِتَابُ لِلْمُدَرِّسِ.', 'The book is the teacher’s.'),
    ],
  },
  {
    id: 'b1-07',
    teach: [
      'For a feminine thing far away, “that” is تِلْكَ (tilka): تِلْكَ شَجَرَةٌ, “That is a tree.”',
      'هَذَا, هَذِهِ, ذَلِكَ and تِلْكَ before a word with al- mean “this …” and “that …”: تِلْكَ الْمَدِينَةُ, “that city”.',
      'A describing word for a feminine noun takes ة too: الْمَدِينَةُ كَبِيرَةٌ, “The city is big.”',
    ],
    words: [
      w('تِلْكَ', 'that (feminine)'),
      w('كَبِيرَةٌ', 'big (feminine)'),
      w('جَمِيلَةٌ', 'beautiful (feminine)'),
      w('غُرْفَةٌ', 'a room'),
    ],
    examples: [
      w('تِلْكَ شَجَرَةٌ.', 'That is a tree.'),
      w('تِلْكَ الْمَدِينَةُ كَبِيرَةٌ.', 'That city is big.'),
      w('هَذِهِ الْغُرْفَةُ جَمِيلَةٌ.', 'This room is beautiful.'),
    ],
  },
  {
    id: 'b1-08',
    teach: [
      'Words that say where: عَلَى “on”, تَحْتَ “under”, خَلْفَ “behind”, أَمَامَ “in front of”. The word after each of them ends in -i.',
      'جَلَسَ (jalasa) means “he sat”. An Arabic sentence can start with the action: جَلَسَ الْوَلَدُ, “The boy sat.”',
    ],
    words: [
      w('عَلَى', 'on'),
      w('تَحْتَ', 'under'),
      w('خَلْفَ', 'behind'),
      w('أَمَامَ', 'in front of'),
      w('جَلَسَ', 'he sat'),
      w('السَّرِيرُ', 'the bed'),
    ],
    examples: [
      w('الْكِتَابُ عَلَى الْمَكْتَبِ.', 'The book is on the desk.'),
      w('الْقَلَمُ تَحْتَ السَّرِيرِ.', 'The pen is under the bed.'),
      w('جَلَسَ الْوَلَدُ أَمَامَ الْمُدَرِّسِ.', 'The boy sat in front of the teacher.'),
      w('الْمَسْجِدُ خَلْفَ الْمَدْرَسَةِ.', 'The mosque is behind the school.'),
    ],
  },
  {
    id: 'b1-09',
    teach: [
      'A describing word comes after its noun and copies it: al- or no al-, the ending, masculine or feminine. الْبَيْتُ الْكَبِيرُ is “the big house”.',
      'Compare: الْبَيْتُ كَبِيرٌ, with no al- on the second word, is a sentence: “The house is big.”',
      'الَّذِي (alladhī) means “who” or “which”, for a masculine noun. For a feminine noun it is الَّتِي (allatī).',
    ],
    words: [
      w('طَوِيلٌ', 'tall, long'),
      w('قَصِيرٌ', 'short'),
      w('جَمِيلٌ', 'beautiful'),
      w('الَّذِي', 'who, which (masculine)'),
      w('الَّتِي', 'who, which (feminine)'),
    ],
    examples: [
      w('الْوَلَدُ الطَّوِيلُ فِي الْمَسْجِدِ.', 'The tall boy is in the mosque.'),
      w('هَذَا بَيْتٌ جَمِيلٌ.', 'This is a beautiful house.'),
      w('الرَّجُلُ الَّذِي فِي الْبَيْتِ مُدَرِّسٌ.', 'The man who is in the house is a teacher.'),
      w('السَّيَّارَةُ الَّتِي أَمَامَ الْبَابِ جَدِيدَةٌ.', 'The car which is in front of the door is new.'),
    ],
  },
  {
    id: 'b1-10',
    teach: [
      'أَبٌ “a father” and أَخٌ “a brother”. Joined to a following noun, their ending becomes long: أَبُو (abū), أَبَا (abā), أَبِي (abī). After a word like مِنْ or لِ, it is أَبِي.',
      'عِنْدَ (ʿinda) says who has something: عِنْدَ الْمُدَرِّسِ سَيَّارَةٌ, “The teacher has a car.” عِنْدِي is “I have”.',
    ],
    words: [
      w('أَبٌ', 'a father'),
      w('أَخٌ', 'a brother'),
      w('أَبُو', 'the father of'),
      w('أَخُو', 'the brother of'),
      w('عِنْدَ', 'with, has'),
      w('عِنْدِي', 'I have'),
    ],
    examples: [
      w('هَذَا أَبُو بِلَالٍ.', 'This is Bilal’s father.'),
      w('هَذَا أَخُو مُحَمَّدٍ.', 'This is Muhammad’s brother.'),
      w('الْكِتَابُ لِأَبِي بِلَالٍ.', 'The book is Bilal’s father’s.'),
      w('عِنْدَ الْمُدَرِّسِ سَيَّارَةٌ جَدِيدَةٌ.', 'The teacher has a new car.'),
    ],
  },
  {
    id: 'b1-11',
    teach: [
      'Small endings say whose: ـي “my”, ـكَ “your”, ـهُ “his”, ـهَا “her”. قَلَمِي “my pen”, بَيْتُهُ “his house”.',
      'An action going on now starts with يَـ (ya-): يَكْتُبُ “he writes”, يَقْرَأُ “he reads”, يَذْهَبُ إِلَى “he goes to”.',
      'The doer ends in -u, and the thing the action is done to ends in -a: يَقْرَأُ الْوَلَدُ الْكِتَابَ, “The boy reads the book.”',
    ],
    words: [
      w('قَلَمِي', 'my pen'),
      w('قَلَمُكَ', 'your pen'),
      w('بَيْتُهُ', 'his house'),
      w('كِتَابُهَا', 'her book'),
      w('يَكْتُبُ', 'he writes'),
      w('يَقْرَأُ', 'he reads'),
      w('يَذْهَبُ', 'he goes'),
      w('إِلَى', 'to'),
    ],
    examples: [
      w('يَقْرَأُ الْمُدَرِّسُ الْكِتَابَ.', 'The teacher reads the book.'),
      w('هَذَا قَلَمِي، وَذَلِكَ قَلَمُكَ.', 'This is my pen, and that is your pen.'),
      w('يَذْهَبُ الْوَلَدُ إِلَى الْمَسْجِدِ.', 'The boy goes to the mosque.'),
      w('أَيْنَ كِتَابُهَا؟ هُوَ عَلَى الْمَكْتَبِ.', 'Where is her book? It is on the desk.'),
    ],
  },
  {
    id: 'b1-12',
    teach: [
      'To a woman, “you” is أَنْتِ (anti), and “your” is the ending ـكِ (-ki): كِتَابُكِ, “your book”.',
      'أَيُّ (ayyu) asks “which?”: أَيُّ كِتَابٍ؟ “Which book?” The word after it ends in -i.',
    ],
    words: [
      w('أَنْتِ', 'you (a woman)'),
      w('كِتَابُكِ', 'your book (to a woman)'),
      w('أُخْتٌ', 'a sister'),
      w('أَيُّ', 'which?'),
    ],
    examples: [
      w('مِنْ أَيْنَ أَنْتِ يَا أُخْتِي؟', 'Where are you from, my sister?'),
      w('أَيْنَ بَيْتُكِ؟', 'Where is your house?'),
      w('أَيُّ قَلَمٍ هَذَا؟', 'Which pen is this?'),
    ],
  },
  {
    id: 'b1-13',
    teach: [
      'Many words for men or mixed groups make their plural with -ūna: مُسْلِمٌ “a Muslim”, مُسْلِمُونَ “Muslims”. After a word like فِي or مِنْ, and for the thing an action is done to, it is -īna.',
      'هَؤُلَاءِ (hā’ulā’i) is “these”, and أُولَئِكَ (ulā’ika) is “those”, for people. هُمْ (hum) is “they”.',
    ],
    words: [
      w('مُسْلِمُونَ', 'Muslims'),
      w('مُدَرِّسُونَ', 'teachers'),
      w('هَؤُلَاءِ', 'these (people)'),
      w('أُولَئِكَ', 'those (people)'),
      w('هُمْ', 'they'),
    ],
    examples: [
      w('هَؤُلَاءِ مُدَرِّسُونَ.', 'These are teachers.'),
      w('أُولَئِكَ مُسْلِمُونَ.', 'Those are Muslims.'),
      w('هُمْ فِي الْمَسْجِدِ.', 'They are in the mosque.'),
    ],
  },
  {
    id: 'b1-14',
    teach: [
      'نَحْنُ (naḥnu) means “we”. The ending ـنَا (-nā) means “our”: بَيْتُنَا, “our house”.',
      'To many people, “you” is أَنْتُمْ (antum).',
    ],
    words: [
      w('نَحْنُ', 'we'),
      w('بَيْتُنَا', 'our house'),
      w('أَنْتُمْ', 'you (many)'),
    ],
    examples: [
      w('نَحْنُ مُسْلِمُونَ.', 'We are Muslims.'),
      w('هَذَا بَيْتُنَا.', 'This is our house.'),
      w('أَيْنَ مُدَرِّسُنَا؟', 'Where is our teacher?'),
      w('أَأَنْتُمْ مِنَ الْهِنْدِ؟', 'Are you from India?'),
    ],
  },
  {
    id: 'b1-15',
    teach: [
      'قَبْلَ (qabla) is “before” and بَعْدَ (baʿda) is “after”. The word after them ends in -i: بَعْدَ الصَّلَاةِ, “after the prayer”.',
      'To many women, “you” is أَنْتُنَّ (antunna), and “they” is هُنَّ (hunna).',
    ],
    words: [
      w('قَبْلَ', 'before'),
      w('بَعْدَ', 'after'),
      w('الصَّلَاةُ', 'the prayer'),
      w('الدَّرْسُ', 'the lesson'),
      w('الْفَجْرُ', 'the dawn'),
      w('أَنْتُنَّ', 'you (many women)'),
      w('هُنَّ', 'they (women)'),
    ],
    examples: [
      w('الدَّرْسُ بَعْدَ الصَّلَاةِ.', 'The lesson is after the prayer.'),
      w('يَذْهَبُ الْوَلَدُ إِلَى الْمَدْرَسَةِ قَبْلَ الْفَجْرِ.', 'The boy goes to school before dawn.'),
      w('هُنَّ فِي الْمَسْجِدِ.', 'They (the women) are in the mosque.'),
    ],
  },
  {
    id: 'b1-16',
    teach: [
      'Feminine words with ة make their plural with -āt: مُسْلِمَةٌ “a Muslim woman”, مُسْلِمَاتٌ “Muslim women”.',
      'This plural never ends in -a. Where another word would end in -a, it ends in -i: رَأَيْتُ الْمُدَرِّسَاتِ, “I saw the women teachers.”',
    ],
    words: [
      w('مُسْلِمَاتٌ', 'Muslim women'),
      w('مُدَرِّسَاتٌ', 'women teachers'),
      w('طَالِبَاتٌ', 'women students'),
      w('سَيَّارَاتٌ', 'cars'),
    ],
    examples: [
      w('الْمُدَرِّسَاتُ فِي الْمَدْرَسَةِ.', 'The women teachers are in the school.'),
      w('هَؤُلَاءِ طَالِبَاتٌ.', 'These are women students.'),
      w('السَّيَّارَاتُ أَمَامَ الْبَيْتِ.', 'The cars are in front of the house.'),
    ],
  },
  {
    id: 'b1-17',
    teach: [
      'Many plurals change the inside of the word: كِتَابٌ, كُتُبٌ “books”; وَلَدٌ, أَوْلَادٌ “boys”. These are learned word by word.',
      'The plural of a thing (not a person) is treated as one feminine thing: هَذِهِ كُتُبٌ جَدِيدَةٌ, “These are new books.”',
    ],
    words: [
      w('كُتُبٌ', 'books'),
      w('بُيُوتٌ', 'houses'),
      w('أَقْلَامٌ', 'pens'),
      w('رِجَالٌ', 'men'),
      w('أَوْلَادٌ', 'boys, children'),
      w('طُلَّابٌ', 'students'),
      w('مَسَاجِدُ', 'mosques'),
    ],
    examples: [
      w('هَذِهِ بُيُوتٌ جَدِيدَةٌ.', 'These are new houses.'),
      w('الْأَوْلَادُ فِي الْمَسْجِدِ.', 'The boys are in the mosque.'),
      w('الْأَقْلَامُ عَلَى الْمَكْتَبِ.', 'The pens are on the desk.'),
    ],
  },
  {
    id: 'b1-18',
    teach: [
      'For two of a thing, add -āni: كِتَابٌ, كِتَابَانِ “two books”. After a word like فِي or مِنْ, and for the thing an action is done to, it is -ayni: فِي بَيْتَيْنِ, “in two houses”.',
      'كَمْ (kam) asks “how many?”. The word after it is singular and ends in -an: كَمْ كِتَابًا؟ “How many books?”',
    ],
    words: [
      w('كِتَابَانِ', 'two books'),
      w('بَابَانِ', 'two doors'),
      w('بِنْتَانِ', 'two girls'),
      w('كَمْ', 'how many?'),
    ],
    examples: [
      w('عِنْدِي قَلَمَانِ.', 'I have two pens.'),
      w('كَمْ وَلَدًا فِي الْبَيْتِ؟', 'How many boys are in the house?'),
      w('فِي الْمَسْجِدِ رَجُلَانِ.', 'There are two men in the mosque.'),
    ],
  },
  {
    id: 'b1-19',
    teach: [
      'From three to ten, the number comes first and the thing counted follows, plural and ending in -i: ثَلَاثَةُ كُتُبٍ, “three books”.',
      'With a masculine thing, the number ends in ة: ثَلَاثَةُ, خَمْسَةُ, عَشَرَةُ.',
    ],
    words: [
      w('ثَلَاثَةٌ', 'three'),
      w('أَرْبَعَةٌ', 'four'),
      w('خَمْسَةٌ', 'five'),
      w('سِتَّةٌ', 'six'),
      w('سَبْعَةٌ', 'seven'),
      w('ثَمَانِيَةٌ', 'eight'),
      w('تِسْعَةٌ', 'nine'),
      w('عَشَرَةٌ', 'ten'),
    ],
    examples: [
      w('عِنْدِي ثَلَاثَةُ أَقْلَامٍ.', 'I have three pens.'),
      w('فِي الْبَيْتِ خَمْسَةُ أَوْلَادٍ.', 'There are five boys in the house.'),
      w('فِي الْمَدِينَةِ عَشَرَةُ بُيُوتٍ.', 'There are ten houses in the city.'),
    ],
  },
  {
    id: 'b1-20',
    teach: [
      'With a feminine thing, the number from three to ten has no ة: ثَلَاثُ بَنَاتٍ, “three girls”. It is the opposite of what you might expect.',
      'Ten with a feminine thing is عَشْرُ (ʿashru), with no vowel on the sh.',
    ],
    words: [
      w('ثَلَاثُ', 'three (with feminine)'),
      w('أَرْبَعُ', 'four (with feminine)'),
      w('خَمْسُ', 'five (with feminine)'),
      w('عَشْرُ', 'ten (with feminine)'),
      w('بَنَاتٌ', 'girls'),
      w('أَخَوَاتٌ', 'sisters'),
    ],
    examples: [
      w('فِي الْمَدْرَسَةِ خَمْسُ مُدَرِّسَاتٍ.', 'There are five women teachers in the school.'),
      w('عِنْدِي ثَلَاثُ أَخَوَاتٍ.', 'I have three sisters.'),
      w('أَمَامَ الْبَيْتِ أَرْبَعُ سَيَّارَاتٍ.', 'There are four cars in front of the house.'),
    ],
  },
  {
    id: 'b1-21',
    teach: ['A look back over the lessons so far: one question from each.'],
    words: [],
    examples: [],
  },
  {
    id: 'b1-22',
    teach: [
      'Some words never take the -n ending. Many names do this: أَحْمَدُ, عُمَرُ, فَاطِمَةُ, مَكَّةُ. So do some plurals, such as مَسَاجِدُ.',
      'Women’s names, men’s names that end in ة, and many names of places are like this.',
    ],
    words: [
      w('أَحْمَدُ', 'Ahmad'),
      w('عُمَرُ', 'Umar'),
      w('فَاطِمَةُ', 'Fatimah'),
      w('مَكَّةُ', 'Makkah'),
    ],
    examples: [
      w('هَذَا عُمَرُ.', 'This is Umar.'),
      w('فَاطِمَةُ فِي الْبَيْتِ.', 'Fatimah is in the house.'),
      w('أَيْنَ أَحْمَدُ؟ هُوَ فِي الْمَسْجِدِ.', 'Where is Ahmad? He is in the mosque.'),
    ],
  },
  {
    id: 'b1-23',
    teach: [
      'After a word like مِنْ, فِي or لِ, these words end in -a, not -i: مِنْ مَكَّةَ, “from Makkah”.',
      'With al-, or as the first word of a joined pair, they take -i again: فِي الْمَسَاجِدِ, “in the mosques”.',
    ],
    words: [
      w('مِنْ مَكَّةَ', 'from Makkah'),
      w('لِأَحْمَدَ', 'Ahmad’s'),
      w('مَعَ', 'with'),
    ],
    examples: [
      w('أَنَا مِنْ مَكَّةَ.', 'I am from Makkah.'),
      w('الْكِتَابُ لِأَحْمَدَ.', 'The book is Ahmad’s.'),
      w('جَلَسَ عُمَرُ مَعَ فَاطِمَةَ.', 'Umar sat with Fatimah.'),
      w('الطُّلَّابُ فِي الْمَسَاجِدِ.', 'The students are in the mosques.'),
    ],
  },
];

export const chapterFor = (id: string) => CHAPTERS.find((c) => c.id === id);
