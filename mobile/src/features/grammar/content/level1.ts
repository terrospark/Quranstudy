import type { Chapter } from '../chapters';
import { w } from './make';

/**
 * Level 1 of the Arabic Ladder (ADR 0022): one rung for each lesson of Book 1 of Dr. V. Abdur
 * Rahim's Madinah Arabic course, in the course's order. Written fresh for Jariya; nothing is
 * copied from the book. Plain Arabic for learning the language, NOT Quran.
 */
export const LEVEL1: readonly Chapter[] = [
  {
    id: 'b1-01',
    teach: [
      'هَذَا means “this”. Point at something near you, say هَذَا, then name it: هَذَا بَيْتٌ, “This is a house.” Arabic needs no word for “is” here.',
      'The ending ـٌ on بَيْتٌ means “a”: “a house”.',
      'To ask “What is this?” say مَا هَذَا؟ To ask a yes-or-no question, put أَ in front: أَهَذَا بَيْتٌ؟ “Is this a house?” Answer نَعَمْ “yes” or لَا “no”.',
      'مَا asks “what?” about things. For people, ask مَنْ, “who?”: مَنْ هَذَا؟ “Who is this?” Answer the same way: هَذَا وَلَدٌ, “This is a boy.”',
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
      w('مَنْ', 'who?'),
      w('رَجُلٌ', 'a man'),
      w('وَلَدٌ', 'a boy'),
      w('طَالِبٌ', 'a student'),
    ],
    examples: [
      w('هَذَا كِتَابٌ.', 'This is a book.'),
      w('مَا هَذَا؟ هَذَا قَلَمٌ.', 'What is this? This is a pen.'),
      w('أَهَذَا بَابٌ؟ نَعَمْ، هَذَا بَابٌ.', 'Is this a door? Yes, this is a door.'),
      w('أَهَذَا جَبَلٌ؟ لَا، هَذَا بَيْتٌ.', 'Is this a mountain? No, this is a house.'),
      w('مَنْ هَذَا؟ هَذَا طَالِبٌ.', 'Who is this? This is a student.'),
      w('أَهَذَا رَجُلٌ؟ لَا، هَذَا وَلَدٌ.', 'Is this a man? No, this is a boy.'),
    ],
  },
  {
    id: 'b1-02',
    teach: [
      'ذَلِكَ means “that”: something further away. ذَلِكَ نَجْمٌ, “That is a star.”',
      'Ask about something far away in the same way: مَا ذَلِكَ؟ “What is that?” about a thing, and مَنْ ذَلِكَ؟ “Who is that?” about a person.',
    ],
    words: [
      w('ذَلِكَ', 'that'),
      w('نَجْمٌ', 'a star'),
      w('قَمَرٌ', 'a moon'),
    ],
    examples: [
      w('ذَلِكَ نَجْمٌ.', 'That is a star.'),
      w('مَا ذَلِكَ؟ ذَلِكَ قَمَرٌ.', 'What is that? That is a moon.'),
      w('أَذَلِكَ رَجُلٌ؟ لَا، ذَلِكَ وَلَدٌ.', 'Is that a man? No, that is a boy.'),
    ],
  },
  {
    id: 'b1-03',
    teach: [
      'Put الْ in front of a word to make it known: كِتَابٌ “a book”, الْكِتَابُ “the book”. With الْ the doubled mark ( ـٌ ) goes, and one mark is left: كِتَابٌ becomes الْكِتَابُ.',
      'Before some letters the لـ of الْ is not said, and the next letter is doubled: الشَّمْسُ. Before the others it is said: الْقَمَرُ. Tap each one to hear it.',
      'A known word, then a describing word without الْ, makes a sentence: الْبَيْتُ كَبِيرٌ, “The house is big.”',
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
      'هُوَ means “he”, and also “it” for a masculine thing.',
      'فِي means “in”. A word after فِي ends in ـِ (kasra): الْبَيْتُ becomes فِي الْبَيْتِ, “in the house”.',
      'أَيْنَ asks “where?”: أَيْنَ الْوَلَدُ؟ “Where is the boy?”',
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
      'أَنَا means “I”. أَنْتَ means “you”, said to a man.',
      'مِنْ means “from”. Before الْ its last letter takes ـَ (fatha): مِنَ الْمَدِينَةِ, “from the city”. Like فِي, the word after it ends in ـِ (kasra).',
    ],
    words: [
      w('أَنَا', 'I'),
      w('أَنْتَ', 'you (to a man)'),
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
      'Two nouns can be joined to say “the … of …”: كِتَابُ الْوَلَدِ, “the boy’s book”. The first noun takes neither الْ nor the doubled mark. The second ends in ـِ (kasra).',
      'In the middle of speech, the alif of الْ is not said. The word before runs straight into the لـ: بَيْتُ الْمُدَرِّسِ. Tap it to hear.',
      'يَا calls someone: يَا مُحَمَّدُ, “O Muhammad”.',
    ],
    words: [
      w('يَا', 'O (calling someone)'),
      w('اسْمٌ', 'a name'),
      w('مُحَمَّدٌ', 'Muhammad, a man’s name'),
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
      'Arabic words are masculine or feminine. Most feminine words end in ة: سَيَّارَةٌ “a car”. For a feminine thing, “this” is هَذِهِ: هَذِهِ سَيَّارَةٌ.',
      'A few words are feminine without ة, such as بِنْتٌ “a girl” and أُمٌّ “a mother”.',
      'لِ at the front of a word means “for” or “belongs to”. With الْ it becomes لِلْ: الْقَلَمُ لِلْمُدَرِّسِ, “The pen is the teacher’s.”',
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
      'For a feminine thing far away, “that” is تِلْكَ: تِلْكَ شَجَرَةٌ, “That is a tree.”',
      'هَذَا, هَذِهِ, ذَلِكَ and تِلْكَ before a word with الْ mean “this …” and “that …”: تِلْكَ الْمَدِينَةُ, “that city”.',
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
      'Words that say where: عَلَى “on”, تَحْتَ “under”, خَلْفَ “behind”, أَمَامَ “in front of”. The word after each of them ends in ـِ (kasra).',
      'جَلَسَ means “he sat”. An Arabic sentence can start with the action: جَلَسَ الْوَلَدُ, “The boy sat.”',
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
      'A describing word comes after its noun and copies it: الْ or no الْ, the ending, masculine or feminine. الْبَيْتُ الْكَبِيرُ is “the big house”.',
      'Compare: الْبَيْتُ كَبِيرٌ, with no الْ on the second word, is a sentence: “The house is big.”',
      'الَّذِي means “who” or “which”, for a masculine noun. For a feminine noun it is الَّتِي.',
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
      'أَبٌ “a father” and أَخٌ “a brother”. Joined to a following noun, their ending becomes long: أَبُو, أَبَا, أَبِي. After a word like مِنْ or لِ, it is أَبِي.',
      'عِنْدَ says who has something: عِنْدَ الْمُدَرِّسِ سَيَّارَةٌ, “The teacher has a car.” عِنْدِي is “I have”.',
    ],
    words: [
      w('أَبٌ', 'a father'),
      w('أَخٌ', 'a brother'),
      w('أَبُو', 'the father of'),
      w('أَخُو', 'the brother of'),
      w('عِنْدَ', 'with, has'),
      w('عِنْدِي', 'I have'),
      w('بِلَالٌ', 'Bilal (a name)'),
      w('زَيْدٌ', 'Zayd (a name)'),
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
      'The same endings join فِي: فِيهِ “in it”, for a thing that is masculine, and فِيهَا “in it”, for a thing that is feminine.',
      'أُحِبُّ means “I love”, and تُحِبُّ “you love”, said to a man. The one that is loved ends in ـَ (fatha): أُحِبُّ الْمُدَرِّسَ, “I love the teacher.”',
    ],
    words: [
      w('قَلَمِي', 'my pen'),
      w('قَلَمُكَ', 'your pen'),
      w('بَيْتُهُ', 'his house'),
      w('كِتَابُهَا', 'her book'),
      w('فِيهِ', 'in it (masculine)'),
      w('فِيهَا', 'in it (feminine)'),
      w('أُحِبُّ', 'I love'),
      w('تُحِبُّ', 'you love (to a man)'),
    ],
    examples: [
      w('هَذَا بَيْتِي. فِيهِ كِتَابٌ جَدِيدٌ.', 'This is my house. In it is a new book.'),
      w('هَذَا قَلَمِي، وَذَلِكَ قَلَمُكَ.', 'This is my pen, and that is your pen.'),
      w('أُحِبُّ الْمُدَرِّسَ.', 'I love the teacher.'),
      w('أَيْنَ كِتَابُهَا؟ هُوَ عَلَى الْمَكْتَبِ.', 'Where is her book? It is on the desk.'),
    ],
  },
  {
    id: 'b1-12',
    teach: [
      'To a woman, “you” is أَنْتِ, and “your” is the ending ـكِ: كِتَابُكِ, “your book”.',
      'أَيُّ asks “which?”: أَيُّ كِتَابٍ؟ “Which book?” The word after it ends in ـِ (kasra).',
    ],
    words: [
      w('أَنْتِ', 'you (to a woman)'),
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
      'Many words for men or mixed groups make their plural with ـُونَ: مُسْلِمٌ “a Muslim”, مُسْلِمُونَ “Muslims”. After a word like فِي or مِنْ, and for the thing an action is done to, it is ـِينَ.',
      'هَؤُلَاءِ is “these”, and أُولَئِكَ is “those”, for people. The و in أُولَئِكَ is written but not said. هُمْ is “they”.',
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
      'نَحْنُ means “we”. The ending ـنَا means “our”: بَيْتُنَا, “our house”.',
      'To many people, “you” is أَنْتُمْ.',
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
      'قَبْلَ is “before” and بَعْدَ is “after”. The word after them ends in ـِ (kasra): بَعْدَ الصَّلَاةِ, “after the prayer”.',
      'To many women, “you” is أَنْتُنَّ, and “they” is هُنَّ.',
    ],
    words: [
      w('قَبْلَ', 'before'),
      w('بَعْدَ', 'after'),
      w('الصَّلَاةُ', 'the prayer'),
      w('الدَّرْسُ', 'the lesson'),
      w('الْفَجْرُ', 'the dawn'),
      w('أَنْتُنَّ', 'you (to many women)'),
      w('هُنَّ', 'they (women)'),
    ],
    examples: [
      w('الدَّرْسُ بَعْدَ الصَّلَاةِ.', 'The lesson is after the prayer.'),
      w('الْوَلَدُ فِي الْمَدْرَسَةِ قَبْلَ الْفَجْرِ.', 'The boy is at school before dawn.'),
      w('هُنَّ فِي الْمَسْجِدِ.', 'They (the women) are in the mosque.'),
    ],
  },
  {
    id: 'b1-16',
    teach: [
      'Many feminine words with ة make their plural with ـَاتٌ: مُسْلِمَةٌ “a Muslim woman”, مُسْلِمَاتٌ “Muslim women”.',
      'This plural never ends in ـَ (fatha). Where another word would end in ـَ, it ends in ـِ (kasra): رَأَيْتُ الْمُدَرِّسَاتِ, “I saw the women teachers.”',
    ],
    words: [
      w('مُسْلِمَاتٌ', 'Muslim women'),
      w('مُدَرِّسَاتٌ', 'women teachers'),
      w('طَالِبَاتٌ', 'women students'),
      w('سَيَّارَاتٌ', 'cars'),
      w('رَأَيْتُ', 'I saw'),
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
      'For two of a thing, add ـَانِ: كِتَابٌ, كِتَابَانِ “two books”. After a word like فِي or مِنْ, and for the thing an action is done to, it is ـَيْنِ: فِي بَيْتَيْنِ, “in two houses”.',
      'كَمْ asks “how many?”. The word after it is singular and ends in ـً: كَمْ كِتَابًا؟ “How many books?”',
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
      'From three to ten, the number comes first and the thing counted follows, plural and ending in ـِ (kasra): ثَلَاثَةُ كُتُبٍ, “three books”.',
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
      'Ten with a feminine thing is عَشْرُ, with no vowel on the sh.',
    ],
    words: [
      w('ثَلَاثُ', 'three (with feminine)'),
      w('أَرْبَعُ', 'four (with feminine)'),
      w('خَمْسُ', 'five (with feminine)'),
      w('سِتُّ', 'six (with feminine)'),
      w('سَبْعُ', 'seven (with feminine)'),
      w('ثَمَانِي', 'eight (with feminine)'),
      w('تِسْعُ', 'nine (with feminine)'),
      w('عَشْرُ', 'ten (with feminine)'),
      w('بَنَاتٌ', 'girls'),
      w('أَخَوَاتٌ', 'sisters'),
    ],
    examples: [
      w('فِي الْمَدْرَسَةِ خَمْسُ مُدَرِّسَاتٍ.', 'There are five women teachers in the school.'),
      w('فِي الْبَيْتِ ثَلَاثُ أَخَوَاتٍ.', 'There are three sisters in the house.'),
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
      'Some words never take the doubled mark ( ـٌ ). Many names do this: أَحْمَدُ, عُمَرُ, فَاطِمَةُ, مَكَّةُ. So do some plurals, such as مَسَاجِدُ.',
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
      'After a word like مِنْ, فِي or لِ, these words end in ـَ (fatha), not ـِ (kasra): مِنْ مَكَّةَ, “from Makkah”.',
      'With الْ, or as the first word of a joined pair, they take ـِ again: فِي الْمَسَاجِدِ, “in the mosques”.',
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
