import type { QuranLesson, QuranLessonStage } from './curriculum.js';

export const STAGES_2_TO_4: QuranLessonStage[] = [
  {
    stage: 2,
    title: 'Clause Structures',
    coverageLabel: '~65% Quran coverage',
    description: 'Idāfah chains, nominal vs. verbal sentences, and top 150 lemmas.',
  },
  {
    stage: 3,
    title: 'Root Families & Verb Forms',
    coverageLabel: '~75% Quran coverage',
    description:
      'Triliteral root families, weak-letter mutations, and derived Forms II, IV, V, VIII, X.',
  },
  {
    stage: 4,
    title: 'Deep Comprehension',
    coverageLabel: '~85% Quran coverage',
    description:
      'Relative pronouns, conditionals, emphasis particles, and full-ayah reading up to top 450 lemmas.',
  },
];

export const LESSONS_2_TO_4: QuranLesson[] = [
  {
    id: 'stage2-lesson-1',
    stage: 2,
    order: 1,
    title: 'Possessive Chains (Iḍāfah)',
    arabicTitle: 'مَالِكِ يَوْمِ الدِّينِ',
    subtitle: 'Iḍāfah & Genitive · Al-Fātiḥah 1:4',
    estimatedMinutes: 4,
    coveragePercent: 58,
    grammarItemIds: ['idafa.01'],
    teach: [
      {
        id: 's2-l1-t1',
        arabic: 'مَالِكِ يَوْمِ الدِّينِ',
        transliteration: 'māliki yawmi d-dīn',
        meaning: 'Master of the Day of Judgment',
        root: 'م ل ك',
        segments: [
          { arabic: 'مَالِكِ', role: 'noun', gloss: 'Master / Owner' },
          { arabic: 'يَوْمِ', role: 'noun', gloss: 'Day' },
          { arabic: 'الدِّينِ', role: 'noun', gloss: 'the Judgment' },
        ],
        grammarNote:
          'Three nouns chained together form a nested iḍāfah; each owned noun takes the -i (genitive) ending.',
      },
      {
        id: 's2-l1-t2',
        arabic: 'كِتَابُ اللَّهِ',
        transliteration: 'kitābu llāhi',
        meaning: 'the Book of Allah',
        root: 'ك ت ب',
        segments: [
          { arabic: 'كِتَابُ', role: 'noun', gloss: 'Book (no الـ)' },
          { arabic: 'اللَّهِ', role: 'noun', gloss: 'of Allah (-i)' },
        ],
        grammarNote:
          'The first noun in an iḍāfah never takes الـ (al-), yet becomes definite through the second noun.',
      },
    ],
    practice: [
      {
        id: 's2-l1-p1',
        prompt: 'In مَالِكِ يَوْمِ الدِّينِ, why does يَوْمِ end in -i?',
        arabic: 'مَالِكِ يَوْمِ الدِّينِ',
        options: ['It is the second noun in an iḍāfah', 'It is a verb', 'It is plural'],
        answer: 0,
        explanation: 'Every possessed/second noun in an iḍāfah takes the genitive (-i) ending.',
      },
      {
        id: 's2-l1-p2',
        prompt: 'Which word means "Day" (root ي و م)?',
        arabic: 'مَالِكِ يَوْمِ الدِّينِ',
        options: ['مَالِكِ', 'يَوْمِ', 'الدِّينِ'],
        answer: 1,
        explanation: 'يَوْمِ (yawmi) means "Day"; الدِّينِ means "Judgment / Recompense".',
      },
      {
        id: 's2-l1-p3',
        prompt: 'Can the first noun of an iḍāfah carry الـ (al-)?',
        arabic: 'كِتَابُ اللَّهِ',
        options: ['No — it drops الـ', 'Yes — always', 'Only in plural'],
        answer: 0,
        explanation: 'The first noun (muḍāf) in an iḍāfah never takes الـ.',
      },
    ],
    apply: {
      chapter: 1,
      verse: 4,
      verseKey: '1:4',
      caption: 'Al-Fātiḥah 1:4',
      translation: 'Master of the Day of Judgment.',
      words: [
        { arabic: 'مَالِكِ', gloss: 'Master', root: 'م ل ك', known: true },
        { arabic: 'يَوْمِ', gloss: 'of the Day', root: 'ي و م', known: true },
        { arabic: 'الدِّينِ', gloss: 'of Judgment', root: 'د ي ن', known: true },
      ],
    },
    unlockedAyahs: [
      { chapter: 1, verse: 4, verseKey: '1:4', caption: 'Al-Fātiḥah 1:4', knownPercent: 95 },
    ],
  },
  {
    id: 'stage2-lesson-2',
    stage: 2,
    order: 2,
    title: 'Nominal vs. Verbal Sentences',
    arabicTitle: 'جُمْلَة اسْمِيَّة · فِعْلِيَّة',
    subtitle: 'Subjects, Verbs & Objects · Al-Fātiḥah 1:6',
    estimatedMinutes: 4,
    coveragePercent: 65,
    grammarItemIds: ['nominal-sentence.01'],
    teach: [
      {
        id: 's2-l2-t1',
        arabic: 'الصِّرَاطَ الْمُسْتَقِيمَ',
        transliteration: 'aṣ-ṣirāṭa l-mustaqīm',
        meaning: 'the straight path',
        root: 'ص ر ط',
        segments: [
          { arabic: 'الصِّرَاطَ', role: 'noun', gloss: 'the path' },
          { arabic: 'الْمُسْتَقِيمَ', role: 'noun', gloss: 'the straight' },
        ],
        grammarNote:
          'An adjective (naʿt) follows its noun and matches it in definiteness (both have الـ) and case (-a).',
      },
      {
        id: 's2-l2-t2',
        arabic: 'نَعْبُدُ',
        transliteration: 'naʿbudu',
        meaning: 'we worship',
        root: 'ع ب د',
        segments: [
          { arabic: 'نَـ', role: 'pronoun', gloss: 'we (present prefix)' },
          { arabic: 'عْبُدُ', role: 'verb', gloss: 'worship' },
        ],
        grammarNote: 'Present-tense verbs use prefixes: يَـ (he), تَـ (you/she), أَ (I), نَـ (we).',
      },
    ],
    practice: [
      {
        id: 's2-l2-p1',
        prompt: 'What does the prefix نَـ mean on نَعْبُدُ?',
        arabic: 'نَعْبُدُ',
        options: ['we', 'they', 'he'],
        answer: 0,
        explanation: 'نَـ (na-) on a present-tense verb means "we".',
      },
      {
        id: 's2-l2-p2',
        prompt: 'Why do both words in الصِّرَاطَ الْمُسْتَقِيمَ have الـ?',
        arabic: 'الصِّرَاطَ الْمُسْتَقِيمَ',
        options: ['Noun + matching adjective', 'It is an iḍāfah', 'It is a verb'],
        answer: 0,
        explanation:
          'An adjective (naʿt) matches its noun in definiteness (الـ), unlike an iḍāfah.',
      },
      {
        id: 's2-l2-p3',
        prompt: 'Which root means "to worship / serve"?',
        arabic: 'نَعْبُدُ',
        options: ['ع ب د', 'ص ر ط', 'ق و م'],
        answer: 0,
        explanation: 'ع ب د is the root of نَعْبُدُ ("we worship") and عَبْد ("servant").',
      },
    ],
    apply: {
      chapter: 1,
      verse: 6,
      verseKey: '1:6',
      caption: 'Al-Fātiḥah 1:6',
      translation: 'Guide us to the straight path.',
      words: [
        { arabic: 'اهْدِنَا', gloss: 'Guide us', root: 'ه د ي', known: true },
        { arabic: 'الصِّرَاطَ', gloss: 'to the path', root: 'ص ر ط', known: true },
        { arabic: 'الْمُسْتَقِيمَ', gloss: 'the straight', root: 'ق و م', known: true },
      ],
    },
    unlockedAyahs: [
      { chapter: 1, verse: 6, verseKey: '1:6', caption: 'Al-Fātiḥah 1:6', knownPercent: 95 },
    ],
  },
  {
    id: 'stage3-lesson-1',
    stage: 3,
    order: 1,
    title: 'Root Families (ر-ح-م & ع-ل-م)',
    arabicTitle: 'الرَّحْمَٰنِ الرَّحِيمِ',
    subtitle: 'Triliteral Roots · Al-Fātiḥah 1:3',
    estimatedMinutes: 4,
    coveragePercent: 72,
    grammarItemIds: ['roots.01'],
    teach: [
      {
        id: 's3-l1-t1',
        arabic: 'الرَّحْمَٰنِ · الرَّحِيمِ',
        transliteration: 'ar-raḥmāni · ar-raḥīm',
        meaning: 'Most Merciful · Especially Merciful',
        root: 'ر ح م',
        rootOccurrences: 339,
        rootSiblings: [
          { lemma: 'رَحْمَٰن', meaning: 'Most Merciful', known: true },
          { lemma: 'رَحِيم', meaning: 'Especially Merciful', known: true },
          { lemma: 'رَحْمَة', meaning: 'mercy', known: false },
          { lemma: 'رَحِمَ', meaning: 'to have mercy', known: false },
        ],
        segments: [
          { arabic: 'الرَّحْمَٰنِ', role: 'noun', gloss: 'vast, all-encompassing mercy' },
          { arabic: 'الرَّحِيمِ', role: 'noun', gloss: 'constant, merciful care' },
        ],
        grammarNote:
          'Both names share the root ر ح م (mercy), differing in pattern (wazn) to express distinct shades of mercy.',
      },
      {
        id: 's3-l1-t2',
        arabic: 'عَلِمَ · عَلِيمٌ · عَالَمِينَ',
        transliteration: 'ʿalima · ʿalīm · ʿālamīn',
        meaning: 'he knew · All-Knowing · worlds',
        root: 'ع ل م',
        rootOccurrences: 854,
        rootSiblings: [
          { lemma: 'عَالَمِين', meaning: 'worlds', known: true },
          { lemma: 'عَلِمَ', meaning: 'he knew', known: true },
          { lemma: 'عَلِيم', meaning: 'All-Knowing', known: true },
          { lemma: 'عِلْم', meaning: 'knowledge', known: false },
        ],
        segments: [
          { arabic: 'عَلِمَ', role: 'verb', gloss: 'he knew' },
          { arabic: 'عَلِيمٌ', role: 'noun', gloss: 'All-Knowing' },
        ],
        grammarNote:
          'Recognizing the three root letters lets you decode an entire family of Quranic words at once.',
      },
    ],
    practice: [
      {
        id: 's3-l1-p1',
        prompt: 'What 3-letter root connects الرَّحْمَٰنِ and الرَّحِيمِ?',
        arabic: 'الرَّحْمَٰنِ الرَّحِيمِ',
        options: ['ر ح م', 'ع ل م', 'ح م د'],
        answer: 0,
        explanation: 'Both share the root ر ح م (mercy).',
      },
      {
        id: 's3-l1-p2',
        prompt: 'Which word belongs to the root ع ل م (to know)?',
        arabic: 'ع ل م',
        options: ['عَلِيمٌ', 'رَحِيمٌ', 'مَالِكِ'],
        answer: 0,
        explanation: 'عَلِيمٌ (All-Knowing) comes from the root ع ل م.',
      },
      {
        id: 's3-l1-p3',
        prompt: 'What does a shared Arabic root tell you?',
        arabic: 'ر ح م',
        options: [
          'A shared core meaning across derived words',
          'Only the tense',
          'Only pluralization',
        ],
        answer: 0,
        explanation: 'Words sharing a triliteral root share a core semantic field.',
      },
    ],
    apply: {
      chapter: 1,
      verse: 3,
      verseKey: '1:3',
      caption: 'Al-Fātiḥah 1:3',
      translation: 'The Entirely Merciful, the Especially Merciful.',
      words: [
        { arabic: 'الرَّحْمَٰنِ', gloss: 'The Entirely Merciful', root: 'ر ح م', known: true },
        { arabic: 'الرَّحِيمِ', gloss: 'The Especially Merciful', root: 'ر ح م', known: true },
      ],
    },
    unlockedAyahs: [
      { chapter: 1, verse: 3, verseKey: '1:3', caption: 'Al-Fātiḥah 1:3', knownPercent: 98 },
    ],
  },
  {
    id: 'stage3-lesson-2',
    stage: 3,
    order: 2,
    title: 'Derived Verb Forms & Weak Roots',
    arabicTitle: 'أَنزَلْنَاهُ · نَسْتَعِينُ',
    subtitle: 'Forms II, IV, X · Al-Qadr 97:1',
    estimatedMinutes: 4,
    coveragePercent: 76,
    grammarItemIds: ['verb-tenses.01'],
    teach: [
      {
        id: 's3-l2-t1',
        arabic: 'نَزَلَ → أَنزَلَ',
        transliteration: 'nazala → anzala',
        meaning: 'it came down → He sent it down (Form IV)',
        root: 'ن ز ل',
        segments: [
          { arabic: 'أَ', role: 'particle', gloss: 'Form IV causative prefix' },
          { arabic: 'نزَلْ', role: 'verb', gloss: 'send down' },
          { arabic: 'نَا', role: 'pronoun', gloss: 'We' },
          { arabic: 'ـهُ', role: 'pronoun', gloss: 'it' },
        ],
        grammarNote:
          'Form IV (أَفْعَلَ) turns "come down" (نَزَلَ) into causative "send down" (أَنزَلَ).',
      },
      {
        id: 's3-l2-t2',
        arabic: 'نَسْتَعِينُ',
        transliteration: 'nastaʿīn',
        meaning: 'we seek help (Form X)',
        root: 'ع و ن',
        segments: [
          { arabic: 'نَـ', role: 'pronoun', gloss: 'we' },
          { arabic: 'سْتَـ', role: 'particle', gloss: 'Form X (seeking)' },
          { arabic: 'عِينُ', role: 'verb', gloss: 'help (weak root ع و ن)' },
        ],
        grammarNote:
          'Form X (اِسْتَفْعَلَ) means "to seek/ask for": from ع و ن (help) → نَسْتَعِينُ (we ask for help).',
      },
    ],
    practice: [
      {
        id: 's3-l2-p1',
        prompt: 'What meaning does Form X (سْتَـ) add in نَسْتَعِينُ?',
        arabic: 'نَسْتَعِينُ',
        options: ['Seeking / asking for help', 'Repeated action', 'Passive'],
        answer: 0,
        explanation:
          'Form X (اِسْتَـ) carries the sense of seeking or asking for the root meaning.',
      },
      {
        id: 's3-l2-p2',
        prompt: 'Break down أَنزَلْنَاهُ:',
        arabic: 'أَنزَلْنَاهُ',
        options: ['We sent it down', 'They went down', 'He asked for it'],
        answer: 0,
        explanation: 'أَنزَلَ (sent down) + نَا (We) + ـهُ (it) = "We sent it down".',
      },
      {
        id: 's3-l2-p3',
        prompt: 'Which root lies behind نَسْتَعِينُ (the و mutates into ي)?',
        arabic: 'نَسْتَعِينُ',
        options: ['ع و ن', 'س ت ع', 'ن ع م'],
        answer: 0,
        explanation: 'The hollow root ع و ن mutates its middle و into ي in Form X.',
      },
    ],
    apply: {
      chapter: 97,
      verse: 1,
      verseKey: '97:1',
      caption: 'Al-Qadr 97:1',
      translation: 'Indeed, We sent it down during the Night of Decree.',
      words: [
        { arabic: 'إِنَّا', gloss: 'Indeed We', known: true },
        { arabic: 'أَنزَلْنَاهُ', gloss: 'sent it down', root: 'ن ز ل', known: true },
        { arabic: 'فِي', gloss: 'in', known: true },
        { arabic: 'لَيْلَةِ', gloss: 'the Night', root: 'ل ي ل', known: false },
        { arabic: 'الْقَدْرِ', gloss: 'of Decree', root: 'ق د ر', known: false },
      ],
    },
    unlockedAyahs: [
      { chapter: 97, verse: 1, verseKey: '97:1', caption: 'Al-Qadr 97:1', knownPercent: 86 },
    ],
  },
  {
    id: 'stage4-lesson-1',
    stage: 4,
    order: 1,
    title: 'Relative Pronouns & Conditionals',
    arabicTitle: 'الَّذِينَ · إِذَا · قَدْ',
    subtitle: 'Top 450 Lemmas · Al-ʿAṣr 103:3',
    estimatedMinutes: 4,
    coveragePercent: 82,
    grammarItemIds: ['inna-sisters.01'],
    teach: [
      {
        id: 's4-l1-t1',
        arabic: 'الَّذِي · الَّذِينَ',
        transliteration: 'alladhī · alladhīna',
        meaning: 'the one who · those who',
        segments: [
          { arabic: 'الَّذِي', role: 'pronoun', gloss: 'the one who (singular)' },
          { arabic: 'الَّذِينَ', role: 'pronoun', gloss: 'those who (plural)' },
        ],
        grammarNote:
          'الَّذِينَ (alladhīna) appears >1,000 times, introducing relative clauses like "those who believe".',
      },
      {
        id: 's4-l1-t2',
        arabic: 'إِذَا · قَدْ',
        transliteration: 'idhā · qad',
        meaning: 'when · certainly / already',
        segments: [
          { arabic: 'إِذَا', role: 'particle', gloss: 'when (future/general)' },
          { arabic: 'قَدْ', role: 'particle', gloss: 'certainly (with past verb)' },
        ],
        grammarNote:
          'إِذَا introduces conditional scenes ("When..."), while قَدْ before a past verb adds certainty.',
      },
    ],
    practice: [
      {
        id: 's4-l1-p1',
        prompt: 'What does الَّذِينَ آمَنُوا mean?',
        arabic: 'الَّذِينَ آمَنُوا',
        options: ['those who believed', 'he who believed', 'do not believe'],
        answer: 0,
        explanation: 'الَّذِينَ means "those who" and آمَنُوا means "they believed".',
      },
      {
        id: 's4-l1-p2',
        prompt: 'Which particle means "when"?',
        arabic: '____',
        options: ['إِذَا', 'قَدْ', 'مِنْ'],
        answer: 0,
        explanation: 'إِذَا (idhā) means "when".',
      },
      {
        id: 's4-l1-p3',
        prompt: 'What does قَدْ add before a past-tense verb?',
        arabic: 'قَدْ أَفْلَحَ',
        options: ['Certainty ("Certainly he succeeded")', 'Negation', 'Future question'],
        answer: 0,
        explanation: 'قَدْ before a past verb emphasizes certainty ("certainly / indeed").',
      },
    ],
    apply: {
      chapter: 103,
      verse: 3,
      verseKey: '103:3',
      caption: 'Al-ʿAṣr 103:3',
      translation: 'Except for those who have believed and done righteous deeds...',
      words: [
        { arabic: 'إِلَّا', gloss: 'Except', known: true },
        { arabic: 'الَّذِينَ', gloss: 'those who', known: true },
        { arabic: 'آمَنُوا', gloss: 'have believed', root: 'أ م ن', known: true },
        { arabic: 'وَعَمِلُوا', gloss: 'and done', root: 'ع م ل', known: false },
        { arabic: 'الصَّالِحَاتِ', gloss: 'righteous deeds', root: 'ص ل ح', known: false },
      ],
    },
    unlockedAyahs: [
      { chapter: 103, verse: 3, verseKey: '103:3', caption: 'Al-ʿAṣr 103:3', knownPercent: 86 },
    ],
  },
  {
    id: 'stage4-lesson-2',
    stage: 4,
    order: 2,
    title: 'Full-Ayah Comprehension',
    arabicTitle: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ',
    subtitle: 'Putting Roots & Grammar Together · Al-Falaq 113:1',
    estimatedMinutes: 4,
    coveragePercent: 85,
    grammarItemIds: ['prepositions.01'],
    teach: [
      {
        id: 's4-l2-t1',
        arabic: 'قُلْ أَعُوذُ',
        transliteration: 'qul aʿūdhu',
        meaning: 'Say: I seek refuge',
        root: 'ع و ذ',
        segments: [
          { arabic: 'قُلْ', role: 'verb', gloss: 'Say! (command)' },
          { arabic: 'أَعُوذُ', role: 'verb', gloss: 'I seek refuge' },
        ],
        grammarNote:
          'The prefix أَ on أَعُوذُ marks "I" (1st person singular present): "I seek refuge".',
      },
      {
        id: 's4-l2-t2',
        arabic: 'بِرَبِّ الْفَلَقِ',
        transliteration: 'bi-rabbi l-falaq',
        meaning: 'in the Lord of daybreak',
        root: 'ر ب ب',
        segments: [
          { arabic: 'بِـ', role: 'preposition', gloss: 'in / with' },
          { arabic: 'رَبِّ', role: 'noun', gloss: 'Lord' },
          { arabic: 'الْفَلَقِ', role: 'noun', gloss: 'of daybreak' },
        ],
        grammarNote:
          'Combines Stage 1 preposition بِـ + Stage 2 iḍāfah (رَبِّ الْفَلَقِ) in one phrase.',
      },
    ],
    practice: [
      {
        id: 's4-l2-p1',
        prompt: 'What does the prefix أَ mean on أَعُوذُ?',
        arabic: 'أَعُوذُ',
        options: ['I (1st person singular)', 'We', 'They'],
        answer: 0,
        explanation: 'أَ (a-) on a present verb marks "I": أَعُوذُ = "I seek refuge".',
      },
      {
        id: 's4-l2-p2',
        prompt: 'What structure is رَبِّ الْفَلَقِ?',
        arabic: 'بِرَبِّ الْفَلَقِ',
        options: ['Iḍāfah (Lord of daybreak)', 'Verb + object', 'Detached pronoun'],
        answer: 0,
        explanation: 'رَبِّ الْفَلَقِ is an iḍāfah following the preposition بِـ.',
      },
      {
        id: 's4-l2-p3',
        prompt: 'What does قُلْ mean?',
        arabic: 'قُلْ',
        options: ['Say! (command)', 'He said', 'They say'],
        answer: 0,
        explanation: 'قُلْ (root ق و ل) is the command form: "Say!".',
      },
    ],
    apply: {
      chapter: 113,
      verse: 1,
      verseKey: '113:1',
      caption: 'Al-Falaq 113:1',
      translation: 'Say, "I seek refuge in the Lord of daybreak."',
      words: [
        { arabic: 'قُلْ', gloss: 'Say', root: 'ق و ل', known: true },
        { arabic: 'أَعُوذُ', gloss: 'I seek refuge', root: 'ع و ذ', known: true },
        { arabic: 'بِرَبِّ', gloss: 'in the Lord', root: 'ر ب ب', known: true },
        { arabic: 'الْفَلَقِ', gloss: 'of daybreak', root: 'ف ل ق', known: false },
      ],
    },
    unlockedAyahs: [
      { chapter: 113, verse: 1, verseKey: '113:1', caption: 'Al-Falaq 113:1', knownPercent: 90 },
    ],
  },
];
