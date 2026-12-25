import { ROUTE } from './route';

/** One line of the story, with its meaning. */
export interface StoryLine {
  ar: string;
  en: string;
}

/**
 * One family's story (ADR 0029), two lines a rung through Levels 1 to 3: a house, a small door, an
 * old book and a letter Bilal cannot read yet. By the last rung he can. Every word is one that its
 * rung or an earlier one has taught, so the story is only ever as hard as the ladder.
 * Plain teaching Arabic written for Jariya: it is not Quran, and no teacher has read it yet.
 */
const LINES: Readonly<Record<string, readonly [StoryLine, StoryLine]>> = {
  'b1-01': [
    { ar: 'هَذَا بَيْتٌ.', en: 'This is a house.' },
    { ar: 'مَا هَذَا؟ هَذَا بَابٌ.', en: 'What is this? This is a door.' },
  ],
  'b1-02': [
    { ar: 'مَنْ هَذَا؟ هَذَا وَلَدٌ.', en: 'Who is this? This is a boy.' },
    { ar: 'أَذَلِكَ نَجْمٌ؟ لَا، ذَلِكَ قَمَرٌ.', en: 'Is that a star? No, that is a moon.' },
  ],
  'b1-03': [
    { ar: 'الْبَيْتُ قَدِيمٌ.', en: 'The house is old.' },
    { ar: 'الْبَابُ صَغِيرٌ.', en: 'The door is small.' },
  ],
  'b1-04a': [
    { ar: 'أَيْنَ الْوَلَدُ؟ هُوَ فِي الْبَيْتِ.', en: 'Where is the boy? He is in the house.' },
    { ar: 'الْمُدَرِّسُ فِي الْمَسْجِدِ.', en: 'The teacher is in the mosque.' },
  ],
  'b1-04b': [
    { ar: 'أَنَا الْوَلَدُ.', en: 'I am the boy.' },
    { ar: 'أَنَا طَالِبٌ مِنَ الْمَدِينَةِ.', en: 'I am a student from the city.' },
  ],
  'b1-05': [
    { ar: 'هَذَا مِفْتَاحُ الْبَيْتِ.', en: 'This is the key of the house.' },
    { ar: 'أَيْنَ مِفْتَاحُ الْبَابِ؟', en: 'Where is the key of the door?' },
  ],
  'b1-06': [
    { ar: 'هَذِهِ أُمٌّ، وَهَذِهِ بِنْتٌ.', en: 'This is a mother, and this is a girl.' },
    { ar: 'الْمِفْتَاحُ لِلْأُمِّ.', en: 'The key is the mother’s.' },
  ],
  'b1-07': [
    { ar: 'تِلْكَ غُرْفَةٌ.', en: 'That is a room.' },
    { ar: 'الْغُرْفَةُ قَدِيمَةٌ.', en: 'The room is old.' },
  ],
  'b1-08': [
    { ar: 'الْبَابُ خَلْفَ السَّرِيرِ.', en: 'The door is behind the bed.' },
    { ar: 'مِفْتَاحُ الْبَابِ تَحْتَ السَّرِيرِ.', en: 'The key of the door is under the bed.' },
  ],
  'b1-09': [
    { ar: 'الْغُرْفَةُ خَلْفَ الْبَابِ. هِيَ صَغِيرَةٌ.', en: 'The room is behind the door. It is small.' },
    { ar: 'الْكِتَابُ الَّذِي فِي الْغُرْفَةِ قَدِيمٌ.', en: 'The book which is in the room is old.' },
  ],
  'b1-10': [
    { ar: 'أَنَا بِلَالٌ. عِنْدِي كِتَابٌ.', en: 'I am Bilal. I have a book.' },
    { ar: 'زَيْدٌ أَخُو بِلَالٍ، وَالْمُدَرِّسُ أَبُو زَيْدٍ.', en: 'Zayd is Bilal’s brother, and the teacher is Zayd’s father.' },
  ],
  'b1-11': [
    { ar: 'هَذَا كِتَابُ أَبِي. فِيهِ اسْمُهُ.', en: 'This is my father’s book. His name is in it.' },
    { ar: 'أُحِبُّ أَبِي، وَأُحِبُّ كِتَابَهُ.', en: 'I love my father, and I love his book.' },
  ],
  'b1-12': [
    { ar: 'أَيْنَ أَبِي يَا أُمِّي؟', en: 'Where is my father, Mother?' },
    { ar: 'ذَهَبَ أَبُوكَ إِلَى الْمَدْرَسَةِ.', en: 'Your father went to the school.' },
  ],
  'b1-13': [
    { ar: 'هَؤُلَاءِ مُدَرِّسُونَ. أَيْنَ أَبِي؟', en: 'These are teachers. Where is my father?' },
    { ar: 'هُمْ فِي الْمَدْرَسَةِ، وَأَبِي فِي الْمَسْجِدِ.', en: 'They are in the school, and my father is in the mosque.' },
  ],
  'b1-14': [
    { ar: 'نَحْنُ فِي بَيْتِنَا.', en: 'We are in our house.' },
    { ar: 'بَيْتُنَا قَدِيمٌ، وَكِتَابُنَا قَدِيمٌ.', en: 'Our house is old, and our book is old.' },
  ],
  'b1-15': [
    { ar: 'أَبِي فِي الْمَسْجِدِ قَبْلَ الْفَجْرِ.', en: 'My father is in the mosque before dawn.' },
    { ar: 'الدَّرْسُ فِي بَيْتِنَا بَعْدَ الصَّلَاةِ.', en: 'The lesson is in our house after the prayer.' },
  ],
  'b1-16': [
    { ar: 'هَؤُلَاءِ طَالِبَاتُ أُمِّي.', en: 'These are my mother’s women students.' },
    { ar: 'هُنَّ فِي الْغُرْفَةِ الْكَبِيرَةِ.', en: 'They are in the big room.' },
  ],
  'b1-17': [
    { ar: 'فِي الْغُرْفَةِ الصَّغِيرَةِ كُتُبٌ قَدِيمَةٌ.', en: 'There are old books in the small room.' },
    { ar: 'هَذِهِ كُتُبُ أَبِي، وَهَذِهِ أَقْلَامُهُ.', en: 'These are my father’s books, and these are his pens.' },
  ],
  'b1-18': [
    { ar: 'كَمْ كِتَابًا فِي الْغُرْفَةِ؟', en: 'How many books are in the room?' },
    { ar: 'عَلَى الْمَكْتَبِ كِتَابَانِ.', en: 'There are two books on the desk.' },
  ],
  'b1-19': [
    { ar: 'عِنْدَ أَبِي عَشَرَةُ كُتُبٍ قَدِيمَةٍ.', en: 'My father has ten old books.' },
    { ar: 'فِي الْغُرْفَةِ تِسْعَةُ كُتُبٍ. أَيْنَ الْكِتَابُ؟', en: 'There are nine books in the room. Where is the book?' },
  ],
  'b1-20': [
    { ar: 'أَمَامَ بَيْتِنَا ثَلَاثُ شَجَرَاتٍ.', en: 'There are three trees in front of our house.' },
    { ar: 'الْبَنَاتُ تَحْتَ الشَّجَرَةِ، وَعِنْدَ أُخْتِي كِتَابٌ.', en: 'The girls are under the tree, and my sister has a book.' },
  ],
  'b1-21': [
    { ar: 'أَهَذَا كِتَابُ أَبِي يَا أُخْتِي؟', en: 'Is this my father’s book, my sister?' },
    { ar: 'نَعَمْ، هُوَ كِتَابُهُ. فِيهِ اسْمُهُ.', en: 'Yes, it is his book. His name is in it.' },
  ],
  'b1-22': [
    { ar: 'أُخْتِي فَاطِمَةُ، وَأَخِي زَيْدٌ.', en: 'My sister is Fatimah, and my brother is Zayd.' },
    { ar: 'عُمَرُ أَخُو أَبِي. أَيْنَ بَيْتُهُ؟', en: 'Umar is my father’s brother. Where is his house?' },
  ],
  'b1-23': [
    { ar: 'بَيْتُ عُمَرَ فِي مَكَّةَ.', en: 'Umar’s house is in Makkah.' },
    { ar: 'الْكِتَابُ مِنْ مَكَّةَ، مِنْ عُمَرَ.', en: 'The book is from Makkah, from Umar.' },
  ],
  'b2-01': [
    { ar: 'إِنَّ أَبِي مَرِيضٌ.', en: 'Indeed my father is sick.' },
    { ar: 'لَعَلَّهُ فِي غُرْفَتِهِ.', en: 'Perhaps he is in his room.' },
  ],
  'b2-02': [
    { ar: 'لَيْسَ أَبِي فِي الْمَدْرَسَةِ.', en: 'My father is not at school.' },
    { ar: 'لَسْتُ بِطَبِيبٍ، وَلَيْسَتْ أُخْتِي بِطَبِيبَةٍ.', en: 'I am not a doctor, and my sister is not a doctor.' },
  ],
  'b2-03': [
    { ar: 'زَيْدٌ أَطْوَلُ مِنْ فَاطِمَةَ.', en: 'Zayd is taller than Fatimah.' },
    { ar: 'الْكِتَابُ قَدِيمٌ، لَكِنَّهُ أَجْمَلُ كِتَابٍ فِي الْبَيْتِ.', en: 'The book is old, but it is the most beautiful book in the house.' },
  ],
  'b2-04': [
    { ar: 'ذَهَبَ أَبِي إِلَى الطَّبِيبِ أَمْسِ لِأَنَّهُ مَرِيضٌ.', en: 'My father went to the doctor yesterday because he is sick.' },
    { ar: 'خَرَجَتْ أُمِّي، وَخَرَجَ زَيْدٌ إِلَى السُّوقِ.', en: 'My mother went out, and Zayd went out to the market.' },
  ],
  'b2-05': [
    { ar: 'فَتَحْتُ الْكِتَابَ الْقَدِيمَ. فِيهِ رِسَالَةٌ!', en: 'I opened the old book. There is a letter in it!' },
    { ar: 'قَرَأْتُ الرِّسَالَةَ، وَمَا فَهِمْتُ.', en: 'I read the letter, and I did not understand.' },
  ],
  'b2-06': [
    { ar: 'قَالَتْ فَاطِمَةُ: الرِّسَالَةُ صَعْبَةٌ.', en: 'Fatimah said: The letter is hard.' },
    { ar: 'قَالَ زَيْدٌ: لِمَ فَتَحْتَ كِتَابَ أَبِي؟', en: 'Zayd said: Why did you open my father’s book?' },
  ],
  'b2-07': [
    { ar: 'كَانَتِ الرِّسَالَةُ فِي الْكِتَابِ.', en: 'The letter was in the book.' },
    { ar: 'ذَهَبْنَا إِلَى الْمَكْتَبَةِ، وَمَا فَهِمْنَا الرِّسَالَةَ.', en: 'We went to the library, and we did not understand the letter.' },
  ],
  'b2-08': [
    { ar: 'دَخَلَتْ أُمِّي الْغُرْفَةَ، وَخَرَجْنَا.', en: 'My mother entered the room, and we went out.' },
    { ar: 'سَأَلَتْ فَاطِمَةَ: أَفَتَحْتُمُ الْكِتَابَ؟', en: 'She asked Fatimah: Did you all open the book?' },
  ],
  'b2-09': [
    { ar: 'سَأَلَنِي أَبِي: أَيْنَ الرِّسَالَةُ؟', en: 'My father asked me: Where is the letter?' },
    { ar: 'قَالَ: مَا أَجْمَلَ هَذِهِ الرِّسَالَةَ!', en: 'He said: How beautiful this letter is!' },
  ],
  'b2-10': [
    { ar: 'يَجْلِسُ أَبِي وَيَقْرَأُ الرِّسَالَةَ الْآنَ.', en: 'My father is sitting and reading the letter now.' },
    { ar: 'زَيْدٌ يَأْكُلُ الطَّعَامَ وَيَشْرَبُ الْمَاءَ.', en: 'Zayd is eating the food and drinking the water.' },
  ],
  'b2-11': [
    { ar: 'لَا أَفْهَمُ الرِّسَالَةَ يَا أَبِي.', en: 'I do not understand the letter, Father.' },
    { ar: 'قَالَ: سَتَفْهَمُ غَدًا.', en: 'He said: You will understand tomorrow.' },
  ],
  'b2-12': [
    { ar: 'أَذْهَبُ إِلَى الْمَدْرَسَةِ صَبَاحًا، وَأَجْلِسُ مَعَ أَبِي مَسَاءً.', en: 'I go to school in the morning, and I sit with my father in the evening.' },
    { ar: 'نَقْرَأُ الدَّرْسَ كُلَّ يَوْمٍ.', en: 'We read the lesson every day.' },
  ],
  'b2-13': [
    { ar: 'فَاطِمَةُ تَكْتُبُ، وَزَيْدٌ يَقْرَأُ.', en: 'Fatimah is writing, and Zayd is reading.' },
    { ar: 'أَتَفْهَمُونَ يَا أَوْلَادُ؟ نَعَمْ، نَفْهَمُ الدَّرْسَ.', en: 'Do you understand, children? Yes, we understand the lesson.' },
  ],
  'b2-14': [
    { ar: 'قَالَ أَبِي: اِقْرَأْ يَا بِلَالُ.', en: 'My father said: Read, Bilal.' },
    { ar: 'قَالَتْ أُمِّي: كُلْ وَاشْرَبْ، فَإِنَّ الدَّرْسَ طَوِيلٌ.', en: 'My mother said: Eat and drink, for the lesson is long.' },
  ],
  'b2-15': [
    { ar: 'قَالَ أَبِي: لَا تَكْتُبْ هُنَا يَا زَيْدُ!', en: 'My father said: Do not write here, Zayd!' },
    { ar: 'كَادَ زَيْدٌ يَكْتُبُ عَلَى الرِّسَالَةِ، وَضَحِكَ أَبِي.', en: 'Zayd almost wrote on the letter, and my father laughed.' },
  ],
  'b2-16': [
    { ar: 'يُرِيدُ زَيْدٌ قَلَمًا أَحْمَرَ.', en: 'Zayd wants a red pen.' },
    { ar: 'أَنَا أُرِيدُ كِتَابًا آخَرَ مِنْ مَكَّةَ.', en: 'I want another book from Makkah.' },
  ],
  'b2-17': [
    { ar: 'أُرِيدُ أَنْ أَفْهَمَ الرِّسَالَةَ.', en: 'I want to understand the letter.' },
    { ar: 'أَدْرُسُ الْعَرَبِيَّةَ مُنْذُ شَهْرٍ.', en: 'I have been studying Arabic for a month.' },
  ],
  'b2-18': [
    { ar: 'نُرِيدُ أَنْ نَكْتُبَ رِسَالَةً كَهَذِهِ.', en: 'We want to write a letter like this one.' },
    { ar: 'زَيْدٌ مِثْلُ أَبِي: يُحِبُّ الْكُتُبَ.', en: 'Zayd is like my father: he loves books.' },
  ],
  'b2-19': [
    { ar: 'قَالَ أَبِي: عُمَرُ مَرِيضٌ. سَأَذْهَبُ إِلَى مَكَّةَ.', en: 'My father said: Umar is sick. I will go to Makkah.' },
    { ar: 'لَنْ أَرْجِعَ غَدًا يَا بِلَالُ.', en: 'I will not return tomorrow, Bilal.' },
  ],
  'b2-20': [
    { ar: 'رَأَيْتُ رِسَالَتَيْنِ فِي الْكِتَابِ.', en: 'I saw two letters in the book.' },
    { ar: 'إِحْدَاهُمَا قَدِيمَةٌ، وَالْأُخْرَى جَدِيدَةٌ.', en: 'One of them is old, and the other is new.' },
  ],
  'b2-21': [
    { ar: 'أَرَجَعَ أَبِي؟ لَمَّا يَرْجِعْ.', en: 'Has my father returned? Not yet.' },
    { ar: 'الرِّسَالَةُ الْجَدِيدَةُ مِنْ أَبِي، لَكِنِّي لَمْ أَفْهَمْهَا.', en: 'The new letter is from my father, but I did not understand it.' },
  ],
  'b2-22': [
    { ar: 'أُرِيدُ أَنْ يَرْجِعَ أَبِي.', en: 'I want my father to return.' },
    { ar: 'لَمْ يَرْجِعْ أَمْسِ، وَلَنْ يَرْجِعَ الْيَوْمَ.', en: 'He did not return yesterday, and he will not return today.' },
  ],
  'b2-23': [
    { ar: 'ذَهَبْتُ إِلَى الْمُدَرِّسِينَ وَسَأَلْتُهُمْ.', en: 'I went to the teachers and asked them.' },
    { ar: 'قَرَأْتُ عِشْرِينَ كِتَابًا، وَمَا فَهِمْتُ الرِّسَالَةَ كُلَّهَا.', en: 'I read twenty books, and I did not understand the whole letter.' },
  ],
  'b2-24': [
    { ar: 'فِي مَكْتَبَةِ الْمَدْرَسَةِ أَلْفَا كِتَابٍ.', en: 'There are two thousand books in the school library.' },
    { ar: 'أُرِيدُ كِتَابًا وَاحِدًا: كِتَابَ أَبِي.', en: 'I want one book: my father’s book.' },
  ],
  'b2-25': [
    { ar: 'قَالَتْ أُمِّي: لَا يَزَالُ أَبُوكَ فِي مَكَّةَ.', en: 'My mother said: Your father is still in Makkah.' },
    { ar: 'كُنْتُ مَشْغُولًا بِالرِّسَالَةِ.', en: 'I was busy with the letter.' },
  ],
  'b2-26': [
    { ar: 'وَصَلَ أَبِي أَمْسِ! وَقَفْنَا أَمَامَ الْبَابِ.', en: 'My father arrived yesterday! We stood in front of the door.' },
    { ar: 'وَضَعَ أَبِي الْمِفْتَاحَ الْقَدِيمَ عَلَى الْمَكْتَبِ.', en: 'My father put the old key on the desk.' },
  ],
  'b2-27': [
    { ar: 'قُلْتُ لِأَبِي: أَظُنُّ الرِّسَالَةَ صَعْبَةً.', en: 'I said to my father: I think the letter is hard.' },
    { ar: 'نَامَ زَيْدٌ، وَمَا نِمْتُ.', en: 'Zayd slept, and I did not sleep.' },
  ],
  'b2-28': [
    { ar: 'رَأَى أَبِي كِتَابَهُ الْقَدِيمَ، وَبَكَى.', en: 'My father saw his old book, and he wept.' },
    { ar: 'قَالَ: هَذِهِ رِسَالَةُ أَبِي.', en: 'He said: This is my father’s letter.' },
  ],
  'b2-29': [
    { ar: 'سَأَلْتُهُ: أَكَتَبَ أَبُوكَ هَذِهِ الرِّسَالَةَ؟', en: 'I asked him: Did your father write this letter?' },
    { ar: 'رَدَّ أَبِي: نَعَمْ، وَمَا نَسِيتُهَا قَطُّ.', en: 'My father answered: Yes, and I have never forgotten it.' },
  ],
  'b2-30': [
    { ar: 'زَيْدٌ وَفَاطِمَةُ دَخَلَا الْغُرْفَةَ.', en: 'Zayd and Fatimah entered the room.' },
    { ar: 'هُمَا يَجْلِسَانِ مَعَ أَبِي الْآنَ.', en: 'The two of them are sitting with my father now.' },
  ],
  'b2-31': [
    { ar: 'قَالَ أَبِي: أَنْتَ طَالِبٌ مُجْتَهِدٌ يَا بِلَالُ.', en: 'My father said: You are a hard-working student, Bilal.' },
    { ar: 'وَفَاطِمَةُ طَالِبَةٌ مُجْتَهِدَةٌ.', en: 'And Fatimah is a hard-working student.' },
  ],
  'b3-01': [
    { ar: 'اسْمُ أُمِّي زَيْنَبُ.', en: 'My mother’s name is Zaynab.' },
    { ar: 'الْفَتَى الَّذِي أَمَامَ الْبَابِ مِنْ مَكَّةَ.', en: 'The young man who is in front of the door is from Makkah.' },
  ],
  'b3-02': [
    { ar: 'دَخَلَ الْفَتَى وَأَبِي يَقْرَأُ.', en: 'The young man came in while my father was reading.' },
    { ar: 'هَلْ أَنْتَ أَحْمَدُ؟ نَعَمْ، أَنَا أَحْمَدُ، وَعُمَرُ أَبِي.', en: 'Are you Ahmad? Yes, I am Ahmad, and Umar is my father.' },
  ],
  'b3-03': [
    { ar: 'سُئِلَ أَحْمَدُ: أَيْنَ وُلِدْتَ؟', en: 'Ahmad was asked: Where were you born?' },
    { ar: 'قَالَ: وُلِدْتُ فِي مَكَّةَ، وَكُتِبَتِ الرِّسَالَةُ فِي بَيْتِنَا.', en: 'He said: I was born in Makkah, and the letter was written in our house.' },
  ],
  'b3-04': [
    { ar: 'الْكِتَابُ مَفْتُوحٌ، وَأَبِي جَالِسٌ أَمَامَهُ.', en: 'The book is open, and my father is sitting in front of it.' },
    { ar: 'اسْمُ الْكَاتِبِ مَكْتُوبٌ تَحْتَ الرِّسَالَةِ.', en: 'The writer’s name is written under the letter.' },
  ],
  'b3-05': [
    { ar: 'قَالَ أَبِي: هَذَا الْكِتَابُ لَا يُبَاعُ.', en: 'My father said: This book is not for sale.' },
    { ar: 'زَيْدٌ نَائِمٌ، وَالطَّعَامُ مَنْسِيٌّ.', en: 'Zayd is asleep, and the food is forgotten.' },
  ],
  'b3-06': [
    { ar: 'أُمِّي فِي الْمَطْبَخِ، وَأَبِي وَأَحْمَدُ فِي الْمَجْلِسِ.', en: 'My mother is in the kitchen, and my father and Ahmad are in the sitting room.' },
    { ar: 'لَعِبَ زَيْدٌ فِي الْمَلْعَبِ وَلَمْ يَرْجِعْ.', en: 'Zayd played in the playground and did not return.' },
  ],
  'b3-07': [
    { ar: 'كَنَسَ زَيْدٌ الْغُرْفَةَ الصَّغِيرَةَ بِالْمِكْنَسَةِ.', en: 'Zayd swept the small room with the broom.' },
    { ar: 'رَأَى فِيهَا مِرْآةً قَدِيمَةً.', en: 'He saw an old mirror in it.' },
  ],
  'b3-08': [
    { ar: 'تَعَالَ يَا بِلَالُ، وَأَعْطِنِي الْمِفْتَاحَ.', en: 'Come, Bilal, and give me the key.' },
    { ar: 'تَعَالَوْا يَا أَوْلَادُ، سَنَقْرَأُ الرِّسَالَةَ.', en: 'Come, children, we will read the letter.' },
  ],
  'b3-09': [
    { ar: 'أَيْنَ الْمِفْتَاحُ؟ هَا هُوَ ذَا.', en: 'Where is the key? Here it is.' },
    { ar: 'كِلْتَا الرِّسَالَتَيْنِ عَلَى الْمَكْتَبِ.', en: 'Both letters are on the desk.' },
  ],
  'b3-10': [
    { ar: 'أَخَذَ أَبِي يَقْرَأُ، وَجَلَسْنَا كُلُّنَا.', en: 'My father began to read, and we all sat down.' },
    { ar: 'قَالَ: أَنْ تَقْرَأَ مَعِي خَيْرٌ لَكَ.', en: 'He said: To read with me is better for you.' },
  ],
  'b3-11': [
    { ar: 'لِأَبِي أَخٌ وَاحِدٌ، وَلَهُ وَلَدٌ.', en: 'My father has one brother, and he has a boy.' },
    { ar: 'الْقَمَرُ فَوْقَ بَيْتِنَا، وَنَحْنُ نَقْرَأُ.', en: 'The moon is above our house, and we are reading.' },
  ],
  'b3-12': [
    { ar: 'جَلَسْنَا مَعَ الرِّسَالَةِ لَيْلًا نِصْفَ سَاعَةٍ.', en: 'We sat with the letter at night for half an hour.' },
    { ar: 'لَوْ دَرَسْتَ يَا زَيْدُ لَفَهِمْتَ.', en: 'Had you studied, Zayd, you would have understood.' },
  ],
  'b3-13': [
    { ar: 'لِيَقْرَأْ بِلَالٌ الْآنَ.', en: 'Let Bilal read now.' },
    { ar: 'أَرِنِي الرِّسَالَةَ يَا أَبِي.', en: 'Show me the letter, Father.' },
  ],
  'b3-14': [
    { ar: 'إِذَا فَهِمْتَ الرِّسَالَةَ فَاقْرَأْهَا.', en: 'When you understand the letter, read it.' },
    { ar: 'إِذَا رَجَعْتُ مِنَ الْمَدْرَسَةِ قَرَأْتُهَا.', en: 'When I return from school, I read it.' },
  ],
  'b3-15': [
    { ar: 'إِنْ تَقْرَأْ كُلَّ يَوْمٍ تَفْهَمْ.', en: 'If you read every day, you will understand.' },
    { ar: 'لَنْ أَخْرُجَ حَتَّى أَفْهَمَهَا.', en: 'I will not go out until I understand it.' },
  ],
  'b3-16': [
    { ar: 'عَلَّمَنِي أَبِي، وَعَلَّمْتُ زَيْدًا.', en: 'My father taught me, and I taught Zayd.' },
    { ar: 'كَلَّمَ أَبِي عُمَرَ مَسَاءً.', en: 'My father spoke to Umar in the evening.' },
  ],
  'b3-17': [
    { ar: 'أَخْرَجَ أَبِي الرِّسَالَةَ مِنَ الْكِتَابِ.', en: 'My father took the letter out of the book.' },
    { ar: 'أَعْطَيْتُهُ الْمِفْتَاحَ الْقَدِيمَ.', en: 'I gave him the old key.' },
  ],
  'b3-18': [
    { ar: 'لَقَدْ كَسَّرَ زَيْدٌ أَقْلَامِي!', en: 'Zayd has indeed smashed my pens!' },
    { ar: 'أَرَى زَيْدٌ أَحْمَدَ الْغُرْفَةَ الصَّغِيرَةَ.', en: 'Zayd showed Ahmad the small room.' },
  ],
  'b3-19': [
    { ar: 'سَيُسَافِرُ أَبِي مَعَ أَحْمَدَ إِلَى مَكَّةَ غَدًا.', en: 'My father will travel with Ahmad to Makkah tomorrow.' },
    { ar: 'حَاوَلْتُ أَنْ أَقْرَأَ الرِّسَالَةَ، وَسَاعَدَتْنِي فَاطِمَةُ.', en: 'I tried to read the letter, and Fatimah helped me.' },
  ],
  'b3-20': [
    { ar: 'تَعَلَّمْنَا الْعَرَبِيَّةَ مِنْ أَبِي.', en: 'We learnt Arabic from my father.' },
    { ar: 'تَذَكَّرْتُهُ لَيْلًا وَهُوَ فِي مَكَّةَ.', en: 'I remembered him at night while he was in Makkah.' },
  ],
  'b3-21': [
    { ar: 'لَيْتَ أَبِي مَعَنَا الْآنَ.', en: 'If only my father were with us now.' },
    { ar: 'تَمَارَضَ زَيْدٌ، وَضَحِكَتْ أُمِّي.', en: 'Zayd pretended to be sick, and my mother laughed.' },
  ],
  'b3-22': [
    { ar: 'اِنْكَسَرَ مِفْتَاحُ الْبَابِ الصَّغِيرِ.', en: 'The key of the small door broke.' },
    { ar: 'لَكِنَّ الْبَابَ انْفَتَحَ!', en: 'But the door opened!' },
  ],
  'b3-23': [
    { ar: 'اِنْتَظَرْنَا أَبِي كُلَّ يَوْمٍ.', en: 'We waited for my father every day.' },
    { ar: 'اِجْتَمَعْنَا فِي الْمَجْلِسِ، وَاسْتَمَعْنَا إِلَى أُمِّي.', en: 'We gathered in the sitting room, and we listened to my mother.' },
  ],
  'b3-24': [
    { ar: 'اِحْمَرَّ وَجْهُ زَيْدٍ وَقَالَ: نَسِيتُ الدَّرْسَ.', en: 'Zayd’s face turned red, and he said: I forgot the lesson.' },
    { ar: 'عَسَى أَنْ يَصِلَ أَبِي الْيَوْمَ.', en: 'Perhaps my father will arrive today.' },
  ],
  'b3-25': [
    { ar: 'اِسْتَيْقَظْتُ قَبْلَ الْفَجْرِ كَيْ أَدْرُسَ.', en: 'I woke up before dawn so that I could study.' },
    { ar: 'عُمَرُ فِي الْمُسْتَشْفَى، وَأَبِي مَعَهُ.', en: 'Umar is in the hospital, and my father is with him.' },
  ],
  'b3-26': [
    { ar: 'أَخَذْتُ أُتَرْجِمُ الرِّسَالَةَ لِزَيْدٍ.', en: 'I began to translate the letter for Zayd.' },
    { ar: 'اِطْمَأَنَّتْ أُمِّي لِأَنَّ عُمَرَ رَجَعَ إِلَى بَيْتِهِ.', en: 'My mother felt at ease because Umar had returned to his house.' },
  ],
  'b3-27': [
    { ar: 'أَيْنَ الرِّسَالَةُ يَا زَيْدُ؟ أَعْطَيْتُكَ إِيَّاهَا.', en: 'Where is the letter, Zayd? I gave it to you.' },
    { ar: 'إِيَّاهُ نَنْتَظِرُ كُلَّ يَوْمٍ.', en: 'It is him we wait for every day.' },
  ],
  'b3-28': [
    { ar: 'قَرَأْتُ الرِّسَالَةَ مَرَّتَيْنِ، وَفَهِمْتُهَا فَهْمًا جَيِّدًا.', en: 'I read the letter twice, and I understood it well.' },
    { ar: 'رَجَعَ أَبِي، وَقُلْتُ: شُكْرًا يَا أَبِي.', en: 'My father returned, and I said: Thank you, Father.' },
  ],
  'b3-29': [
    { ar: 'بَكَى أَبِي حُبًّا لِأَبِيهِ.', en: 'My father wept out of love for his father.' },
    { ar: 'جَلَسْنَا فِي الْبَيْتِ خَوْفًا مِنَ الْمَطَرِ.', en: 'We sat in the house for fear of the rain.' },
  ],
  'b3-30': [
    { ar: 'اِشْتَرَى أَبِي لِتْرًا حَلِيبًا، وَقَلَمًا أَحْمَرَ لِزَيْدٍ.', en: 'My father bought a litre of milk, and a red pen for Zayd.' },
    { ar: 'فَاطِمَةُ أَحْسَنُ مِنِّي خَطًّا.', en: 'Fatimah has better handwriting than I have.' },
  ],
  'b3-31': [
    { ar: 'كَيْفَ رَجَعَ زَيْدٌ مِنَ الْمَدْرَسَةِ؟ رَجَعَ ضَاحِكًا.', en: 'How did Zayd come back from school? He came back laughing.' },
    { ar: 'ذَهَبْتُ مَعَ أَبِي إِلَى الْمَسْجِدِ مَاشِيًا.', en: 'I went with my father to the mosque on foot.' },
  ],
  'b3-32': [
    { ar: 'قَرَأَ أَبِي الرِّسَالَةَ، وَبَكَيْنَا كُلُّنَا إِلَّا زَيْدًا.', en: 'My father read the letter, and we all wept except Zayd.' },
    { ar: 'زَيْدٌ يُرِيدُ الْحَلِيبَ.', en: 'Zayd wants the milk.' },
  ],
  'b3-33': [
    { ar: 'وَاللَّهِ لَأَكْتُبَنَّ رِسَالَةً إِلَى عُمَرَ.', en: 'By Allah, I will surely write a letter to Umar.' },
    { ar: 'لَيْسَتِ الرِّسَالَةُ بِصَعْبَةٍ، بَلْ هِيَ سَهْلَةٌ.', en: 'The letter is not hard; rather, it is easy.' },
  ],
  'b3-34': [
    { ar: 'فِي الرِّسَالَةِ: يَا إِبْرَاهِيمُ، تَعَلَّمِ الْعَرَبِيَّةَ، فَإِنَّهَا مِفْتَاحٌ.', en: 'In the letter: Ibrahim, learn Arabic, for it is a key.' },
    { ar: 'وَالْيَوْمَ أَفْتَحُ الْقُرْآنَ وَأَقْرَأُ.', en: 'And today I open the Quran, and I read.' },
  ],
};

/** The two lines a rung adds, or null where the story has not begun (the Ground). */
export const storyOf = (waypointId: string): readonly StoryLine[] | null => LINES[waypointId] ?? null;

/** Every line before this rung's, in the ladder's order. */
export function storyBefore(waypointId: string): readonly StoryLine[] {
  const at = ROUTE.findIndex((w) => w.id === waypointId);
  return at < 0 ? [] : ROUTE.slice(0, at).flatMap((w) => LINES[w.id] ?? []);
}

/** All the lines by rung, for the checks and for the voice notebook. */
export const STORY = LINES;
