import { LESSONS_2_TO_4, STAGES_2_TO_4 } from './stages2to4.js';

export interface LessonSegment {
  arabic: string;
  role: 'preposition' | 'noun' | 'article' | 'pronoun' | 'verb' | 'particle';
  gloss: string;
}

export interface RootSiblingItem {
  lemma: string;
  meaning: string;
  known?: boolean;
}

export interface TeachItem {
  id: string;
  /**
   * Where the Mushaf writes these words ("surah:ayah:word"). Clients draw them from Quran Foundation;
   * `arabic` is only for app versions that came before this field. Absent when it is not Quran.
   */
  places?: string[];
  arabic: string;
  transliteration: string;
  meaning: string;
  root?: string;
  rootOccurrences?: number;
  rootSiblings?: RootSiblingItem[];
  segments: LessonSegment[];
  grammarNote: string;
}

export interface PracticeItem {
  id: string;
  /** As in TeachItem; absent for a blank or bare root letters. */
  places?: string[];
  prompt: string;
  arabic: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface ApplyWordGloss {
  arabic: string;
  gloss: string;
  root?: string;
  known: boolean;
}

export interface UnlockedAyah {
  chapter: number;
  verse: number;
  verseKey: string;
  caption: string;
}

export interface ApplyStep {
  chapter: number;
  verse: number;
  verseKey: string;
  caption: string;
  translation: string;
  words: ApplyWordGloss[];
}

export interface QuranLesson {
  id: string;
  stage: number;
  order: number;
  title: string;
  arabicTitle: string;
  subtitle: string;
  estimatedMinutes: number;
  grammarItemIds: string[];
  teach: TeachItem[];
  practice: PracticeItem[];
  apply: ApplyStep;
  /** Ayat offered for reading once this lesson is complete. */
  unlockedAyahs: UnlockedAyah[];
}

export interface QuranLessonStage {
  stage: number;
  title: string;
  /** Always empty: no honest figure exists for a stage. Kept because installed apps read it. */
  coverageLabel: string;
  description: string;
}

export interface QuranLessonCurriculum {
  version: number;
  stages: QuranLessonStage[];
  lessons: QuranLesson[];
}

export function loadQuranLessons(): QuranLessonCurriculum {
  return {
    version: 1,
    stages: [
      {
        stage: 1,
        title: 'Foundations',
        coverageLabel: '',
        description:
          'High-frequency prepositions, pronouns, particles, and core nouns/verbs unlocked inside real ayahs.',
      },
      ...STAGES_2_TO_4,
    ],
    lessons: [
      {
        id: 'stage1-lesson-1',
        stage: 1,
        order: 1,
        title: 'In the Name & Praise',
        arabicTitle: 'بِسْمِ اللَّهِ وَالْحَمْدُ',
        subtitle: 'Prepositions بِـ & لِـ · Al-Fātiḥah 1:2',
        estimatedMinutes: 4,
        grammarItemIds: ['prepositions.01', 'idafa.01'],
        teach: [
          {
            id: 's1-l1-t1',
            places: ['1:1:1'],
            arabic: 'بِسْمِ',
            transliteration: 'bi-smi',
            meaning: 'In the name of',
            root: 'س م و',
            rootOccurrences: 381,
            rootSiblings: [
              { lemma: 'ٱسْم', meaning: 'name', known: true },
              { lemma: 'سَمَآء', meaning: 'sky / heaven', known: false },
              { lemma: 'سَمَّىٰ', meaning: 'he named', known: false },
              { lemma: 'مُسَمًّى', meaning: 'appointed / named', known: false },
            ],
            segments: [
              { arabic: 'بِـ', role: 'preposition', gloss: 'in / with' },
              { arabic: 'اسْمِ', role: 'noun', gloss: 'name' },
            ],
            grammarNote:
              'The attached preposition بِـ (bi-) means "in" or "with" and gives the following noun an -i ending.',
          },
          {
            id: 's1-l1-t2',
            places: ['1:2:2'],
            arabic: 'لِلَّهِ',
            transliteration: 'lillāhi',
            meaning: 'belongs to Allah',
            root: 'أ ل ه',
            rootOccurrences: 2851,
            rootSiblings: [
              { lemma: 'ٱللَّه', meaning: 'Allah', known: true },
              { lemma: 'إِلَٰه', meaning: 'god / deity', known: false },
              { lemma: 'ٱللَّهُمَّ', meaning: 'O Allah', known: false },
            ],
            segments: [
              { arabic: 'لِـ', role: 'preposition', gloss: 'for / belongs to' },
              { arabic: 'اللَّهِ', role: 'noun', gloss: 'Allah' },
            ],
            grammarNote:
              'The attached preposition لِـ (li-) means "for" or "belongs to" and also triggers the -i ending.',
          },
          {
            id: 's1-l1-t3',
            places: ['1:2:3', '1:2:4'],
            arabic: 'رَبِّ الْعَالَمِينَ',
            transliteration: 'rabbi l-ʿālamīn',
            meaning: 'Lord of all the worlds',
            root: 'ر ب ب',
            rootOccurrences: 980,
            rootSiblings: [
              { lemma: 'رَبّ', meaning: 'Lord / Sustainer', known: true },
              { lemma: 'رَبَّانِىّ', meaning: 'devoted scholar', known: false },
              { lemma: 'رِبِّىّ', meaning: 'devout followers', known: false },
            ],
            segments: [
              { arabic: 'رَبِّ', role: 'noun', gloss: 'Lord / Sustainer' },
              { arabic: 'الْـ', role: 'article', gloss: 'the' },
              { arabic: 'عَالَمِينَ', role: 'noun', gloss: 'worlds' },
            ],
            grammarNote:
              'Two nouns linked without "of" form an iḍāfah (possessive chain): "Lord of the worlds".',
          },
        ],
        practice: [
          {
            id: 's1-l1-p1',
            places: ['1:2:2'],
            prompt: 'What does the attached prefix لِـ mean in لِلَّهِ?',
            arabic: 'لِلَّهِ',
            options: ['from', 'for / belongs to', 'upon'],
            answer: 1,
            explanation:
              'لِـ (li-) means "for" or "belongs to", so لِلَّهِ means "belongs to Allah".',
          },
          {
            id: 's1-l1-p2',
            places: ['1:1:1'],
            prompt: 'Which two parts make up بِسْمِ?',
            arabic: 'بِسْمِ',
            options: [
              'بِـ (in/with) + اسْمِ (name)',
              'بَـ (after) + سَمَ (sky)',
              'لِـ (for) + اسْمِ (name)',
            ],
            answer: 0,
            explanation: 'بِـ attaches directly to اسْمِ (name) to form بِسْمِ — "In the name of".',
          },
          {
            id: 's1-l1-p3',
            places: ['1:2:3'],
            prompt: 'Complete the phrase: رَبِّ ____ ("Lord of all the worlds")',
            arabic: 'رَبِّ ____',
            options: ['السَّمَاءِ', 'الْعَالَمِينَ', 'الْيَوْمِ'],
            answer: 1,
            explanation: 'رَبِّ الْعَالَمِينَ is an iḍāfah meaning "Lord of all the worlds".',
          },
        ],
        apply: {
          chapter: 1,
          verse: 2,
          verseKey: '1:2',
          caption: 'Al-Fātiḥah 1:2',
          translation: 'All praise is due to Allah, Lord of all the worlds.',
          words: [
            { arabic: 'الْحَمْدُ', gloss: 'All praise', root: 'ح م د', known: false },
            { arabic: 'لِلَّهِ', gloss: 'belongs to Allah', root: 'أ ل ه', known: true },
            { arabic: 'رَبِّ', gloss: 'Lord / Sustainer', root: 'ر ب ب', known: true },
            { arabic: 'الْعَالَمِينَ', gloss: 'of all the worlds', root: 'ع ل م', known: true },
          ],
        },
        unlockedAyahs: [
          { chapter: 1, verse: 1, verseKey: '1:1', caption: 'Al-Fātiḥah 1:1' },
          { chapter: 1, verse: 2, verseKey: '1:2', caption: 'Al-Fātiḥah 1:2' },
        ],
      },
      {
        id: 'stage1-lesson-2',
        stage: 1,
        order: 2,
        title: 'Where & From: Core Prepositions',
        arabicTitle: 'فِي · مِنْ · عَلَى · إِلَى',
        subtitle: 'Ḥurūf al-Jarr · Al-Baqarah 2:2',
        estimatedMinutes: 4,
        grammarItemIds: ['prepositions.02'],
        teach: [
          {
            id: 's1-l2-t1',
            places: ['2:2:5'],
            arabic: 'فِيهِ',
            transliteration: 'fīhi',
            meaning: 'in it',
            segments: [
              { arabic: 'فِي', role: 'preposition', gloss: 'in' },
              { arabic: 'ـهِ', role: 'pronoun', gloss: 'it / him' },
            ],
            grammarNote:
              'فِي (fī, "in") appears over 1,700 times in the Quran. Attaching ـهِ means "in it".',
          },
          {
            id: 's1-l2-t2',
            places: ['96:2:3', '83:23:1', '96:8:2'],
            arabic: 'مِنْ · عَلَى · إِلَى',
            transliteration: 'min · ʿalā · ilā',
            meaning: 'from · upon · toward',
            segments: [
              { arabic: 'مِنْ', role: 'preposition', gloss: 'from / of' },
              { arabic: 'عَلَى', role: 'preposition', gloss: 'upon / on' },
              { arabic: 'إِلَى', role: 'preposition', gloss: 'to / toward' },
            ],
            grammarNote:
              'Every preposition (ḥarf jarr) puts the following noun into the genitive (-i) case.',
          },
          {
            id: 's1-l2-t3',
            places: ['2:2:7'],
            arabic: 'لِلْمُتَّقِينَ',
            transliteration: 'lil-muttaqīn',
            meaning: 'for the God-conscious',
            root: 'و ق ي',
            segments: [
              { arabic: 'لِـ', role: 'preposition', gloss: 'for' },
              { arabic: 'الْمُتَّقِينَ', role: 'noun', gloss: 'the mindful of Allah' },
            ],
            grammarNote:
              'الْـ (al-) drops its alif when لِـ attaches: لِـ + الْمُتَّقِينَ → لِلْمُتَّقِينَ.',
          },
        ],
        practice: [
          {
            id: 's1-l2-p1',
            places: ['2:2:5'],
            prompt: 'What does فِيهِ mean?',
            arabic: 'فِيهِ',
            options: ['from him', 'in it', 'upon them'],
            answer: 1,
            explanation: 'فِي means "in" and ـهِ means "it/him", so فِيهِ means "in it".',
          },
          {
            id: 's1-l2-p2',
            prompt: 'Which preposition means "from"?',
            arabic: '____',
            options: ['عَلَى', 'إِلَى', 'مِنْ'],
            answer: 2,
            explanation: 'مِنْ (min) means "from" or "of"; عَلَى is "upon" and إِلَى is "toward".',
          },
          {
            id: 's1-l2-p3',
            places: ['2:2:7'],
            prompt: 'Which preposition is attached to الْمُتَّقِينَ in لِلْمُتَّقِينَ?',
            arabic: 'لِلْمُتَّقِينَ',
            options: ['لِـ (for)', 'بِـ (with)', 'فِي (in)'],
            answer: 0,
            explanation: 'لِـ (for) attaches to الْمُتَّقِينَ and drops the alif of الْـ.',
          },
        ],
        apply: {
          chapter: 2,
          verse: 2,
          verseKey: '2:2',
          caption: 'Al-Baqarah 2:2',
          translation:
            'This is the Book about which there is no doubt, a guidance for the God-conscious.',
          words: [
            { arabic: 'ذَٰلِكَ', gloss: 'That / This', known: false },
            { arabic: 'الْكِتَابُ', gloss: 'the Book', root: 'ك ت ب', known: false },
            { arabic: 'لَا', gloss: 'no', known: false },
            { arabic: 'رَيْبَ', gloss: 'doubt', root: 'ر ي ب', known: false },
            { arabic: 'فِيهِ', gloss: 'in it', known: true },
            { arabic: 'هُدًى', gloss: 'a guidance', root: 'ه د ي', known: false },
            {
              arabic: 'لِّلْمُتَّقِينَ',
              gloss: 'for the God-conscious',
              root: 'و ق ي',
              known: true,
            },
          ],
        },
        unlockedAyahs: [
          { chapter: 2, verse: 2, verseKey: '2:2', caption: 'Al-Baqarah 2:2' },
          { chapter: 2, verse: 5, verseKey: '2:5', caption: 'Al-Baqarah 2:5' },
        ],
      },
      {
        id: 'stage1-lesson-3',
        stage: 1,
        order: 3,
        title: 'Who & Not: Pronouns & Negation',
        arabicTitle: 'هُوَ · هُمْ · أَنْتَ · لَا',
        subtitle: 'Detached Pronouns · Al-Ikhlāṣ 112:1',
        estimatedMinutes: 4,
        grammarItemIds: ['pronouns.01'],
        teach: [
          {
            id: 's1-l3-t1',
            places: ['112:1:2', '107:6:2'],
            arabic: 'هُوَ · هُمْ',
            transliteration: 'huwa · hum',
            meaning: 'He / it · They (masculine)',
            segments: [
              { arabic: 'هُوَ', role: 'pronoun', gloss: 'He / it' },
              { arabic: 'هُمْ', role: 'pronoun', gloss: 'They' },
            ],
            grammarNote:
              'Detached pronouns stand alone as subjects. Arabic omits "is": هُوَ اللَّهُ = "He is Allah".',
          },
          {
            id: 's1-l3-t2',
            places: ['88:21:3', '56:67:2'],
            arabic: 'أَنْتَ · نَحْنُ',
            transliteration: 'anta · naḥnu',
            meaning: 'You (singular) · We',
            segments: [
              { arabic: 'أَنْتَ', role: 'pronoun', gloss: 'You' },
              { arabic: 'نَحْنُ', role: 'pronoun', gloss: 'We' },
            ],
            grammarNote: 'أَنْتَ addresses one person; نَحْنُ means "We".',
          },
          {
            id: 's1-l3-t3',
            places: ['2:2:3'],
            arabic: 'لَا',
            transliteration: 'lā',
            meaning: 'no / not',
            segments: [{ arabic: 'لَا', role: 'particle', gloss: 'no / not' }],
            grammarNote:
              'لَا (lā) appears over 1,700 times to negate nouns and verbs, as in لَا إِلَٰهَ إِلَّا اللَّهُ.',
          },
        ],
        practice: [
          {
            id: 's1-l3-p1',
            places: ['112:1:2', '112:1:3', '112:1:4'],
            prompt: 'Why is there no word for "is" in هُوَ اللَّهُ أَحَدٌ?',
            arabic: 'هُوَ اللَّهُ أَحَدٌ',
            options: [
              'Arabic equational sentences imply "is" in the present',
              'أَحَدٌ means "is"',
              'هُوَ means "is"',
            ],
            answer: 0,
            explanation:
              'A nominal sentence (Jumlah Ismiyyah) links subject + predicate without an explicit "is".',
          },
          {
            id: 's1-l3-p2',
            prompt: 'Which pronoun means "They"?',
            arabic: '____',
            options: ['أَنْتَ', 'نَحْنُ', 'هُمْ'],
            answer: 2,
            explanation: 'هُمْ (hum) means "They"; نَحْنُ is "We" and أَنْتَ is "You".',
          },
          {
            id: 's1-l3-p3',
            places: ['2:2:3', '2:2:4', '2:2:5'],
            prompt: 'What does لَا do in لَا رَيْبَ فِيهِ?',
            arabic: 'لَا رَيْبَ فِيهِ',
            options: ['Negates: "there is no doubt in it"', 'Asks a question', 'Means "certainly"'],
            answer: 0,
            explanation: 'لَا negates the noun رَيْبَ (doubt): "no doubt in it".',
          },
        ],
        apply: {
          chapter: 112,
          verse: 1,
          verseKey: '112:1',
          caption: 'Al-Ikhlāṣ 112:1',
          translation: 'Say, "He is Allah, [who is] One."',
          words: [
            { arabic: 'قُلْ', gloss: 'Say', root: 'ق و ل', known: false },
            { arabic: 'هُوَ', gloss: 'He [is]', known: true },
            { arabic: 'اللَّهُ', gloss: 'Allah', root: 'أ ل ه', known: true },
            { arabic: 'أَحَدٌ', gloss: 'One', root: 'أ ح د', known: false },
          ],
        },
        unlockedAyahs: [
          {
            chapter: 112,
            verse: 1,
            verseKey: '112:1',
            caption: 'Al-Ikhlāṣ 112:1',
          },
          {
            chapter: 112,
            verse: 2,
            verseKey: '112:2',
            caption: 'Al-Ikhlāṣ 112:2',
          },
        ],
      },
      {
        id: 'stage1-lesson-4',
        stage: 1,
        order: 4,
        title: 'His, Their, Our: Attached Pronouns',
        arabicTitle: 'ـهُ · ـهُمْ · ـنَا · ـكَ',
        subtitle: 'Attached Suffixes · Al-Fātiḥah 1:5',
        estimatedMinutes: 4,
        grammarItemIds: ['pronouns.02'],
        teach: [
          {
            id: 's1-l4-t1',
            places: ['91:14:5', '36:16:2'],
            arabic: 'رَبُّهُمْ · رَبُّنَا',
            transliteration: 'rabbuhum · rabbunā',
            meaning: 'their Lord · our Lord',
            root: 'ر ب ب',
            segments: [
              { arabic: 'رَبُّ', role: 'noun', gloss: 'Lord' },
              { arabic: 'ـهُمْ', role: 'pronoun', gloss: 'their' },
              { arabic: 'ـنَا', role: 'pronoun', gloss: 'our' },
            ],
            grammarNote:
              'Attaching a pronoun suffix to a noun shows possession ("their Lord", "our Lord").',
          },
          {
            id: 's1-l4-t2',
            places: ['1:5:1'],
            arabic: 'إِيَّاكَ',
            transliteration: 'iyyāka',
            meaning: 'You alone',
            segments: [
              { arabic: 'إِيَّا', role: 'particle', gloss: 'object marker (emphasis)' },
              { arabic: 'ـكَ', role: 'pronoun', gloss: 'You' },
            ],
            grammarNote:
              'ـكَ (-ka) means "you/your" (singular). Placing إِيَّاكَ first emphasizes "You alone".',
          },
          {
            id: 's1-l4-t3',
            places: ['1:6:1'],
            arabic: 'اهْدِنَا',
            transliteration: 'ihdinā',
            meaning: 'Guide us',
            root: 'ه د ي',
            segments: [
              { arabic: 'اهْدِ', role: 'verb', gloss: 'Guide (command)' },
              { arabic: 'ـنَا', role: 'pronoun', gloss: 'us' },
            ],
            grammarNote: 'When attached to a verb, ـنَا (-nā) means "us" (the object): "Guide us".',
          },
        ],
        practice: [
          {
            id: 's1-l4-p1',
            places: ['36:16:2', '1:6:1'],
            prompt: 'What does ـنَا mean at the end of رَبُّنَا and اهْدِنَا?',
            arabic: 'رَبُّنَا · اهْدِنَا',
            options: ['our / us', 'their / them', 'your / you'],
            answer: 0,
            explanation:
              'ـنَا (-nā) means "our" on a noun (رَبُّنَا) and "us" on a verb (اهْدِنَا).',
          },
          {
            id: 's1-l4-p2',
            places: ['91:14:5'],
            prompt: 'Break down رَبُّهُمْ:',
            arabic: 'رَبُّهُمْ',
            options: [
              'رَبُّ (Lord) + ـهُمْ (their)',
              'رَبُّ (Lord) + ـكَ (your)',
              'رَبُّ (Lord) + ـنَا (our)',
            ],
            answer: 0,
            explanation: 'ـهُمْ (-hum) attached to رَبُّ means "their Lord".',
          },
          {
            id: 's1-l4-p3',
            places: ['1:5:1'],
            prompt: 'Which suffix means "you" in إِيَّاكَ?',
            arabic: 'إِيَّاكَ',
            options: ['ـكَ', 'ـهُ', 'ـنَا'],
            answer: 0,
            explanation: 'ـكَ (-ka) refers to "you" (masculine singular).',
          },
        ],
        apply: {
          chapter: 1,
          verse: 5,
          verseKey: '1:5',
          caption: 'Al-Fātiḥah 1:5',
          translation: 'It is You we worship and You we ask for help.',
          words: [
            { arabic: 'إِيَّاكَ', gloss: 'You alone', known: true },
            { arabic: 'نَعْبُدُ', gloss: 'we worship', root: 'ع ب د', known: false },
            { arabic: 'وَإِيَّاكَ', gloss: 'and You alone', known: true },
            { arabic: 'نَسْتَعِينُ', gloss: 'we ask for help', root: 'ع و ن', known: false },
          ],
        },
        unlockedAyahs: [
          { chapter: 1, verse: 5, verseKey: '1:5', caption: 'Al-Fātiḥah 1:5' },
          { chapter: 1, verse: 6, verseKey: '1:6', caption: 'Al-Fātiḥah 1:6' },
        ],
      },
      {
        id: 'stage1-lesson-5',
        stage: 1,
        order: 5,
        title: 'Connectors & High-Frequency Verbs',
        arabicTitle: 'وَ · إِنَّ · قَالَ · كَانَ',
        subtitle: 'Top Connectors & Verbs · Al-ʿAṣr 103:2',
        estimatedMinutes: 4,
        grammarItemIds: ['inna-sisters.01'],
        teach: [
          {
            id: 's1-l5-t1',
            places: ['103:3:4', '108:2:1', '103:2:1'],
            arabic: 'وَ · فَـ · إِنَّ',
            transliteration: 'wa · fa · inna',
            meaning: 'and · so/then · Indeed',
            segments: [
              { arabic: 'وَ', role: 'particle', gloss: 'and' },
              { arabic: 'فَـ', role: 'particle', gloss: 'so / then' },
              { arabic: 'إِنَّ', role: 'particle', gloss: 'Indeed / Truly' },
            ],
            grammarNote:
              'وَ (wa, "and") is the single most frequent token in the Quran (~9,800 times). إِنَّ adds emphasis ("Indeed").',
          },
          {
            id: 's1-l5-t2',
            places: ['20:19:1', '75:38:2'],
            arabic: 'قَالَ · كَانَ',
            transliteration: 'qāla · kāna',
            meaning: 'he said · he/it was',
            root: 'ق و ل',
            segments: [
              { arabic: 'قَالَ', role: 'verb', gloss: 'he said' },
              { arabic: 'كَانَ', role: 'verb', gloss: 'was / is always' },
            ],
            grammarNote:
              'قَالَ (root ق و ل, >1,700 times) and كَانَ (root ك و ن, >1,350 times) are the two most common verbs in the Quran.',
          },
          {
            id: 's1-l5-t3',
            places: ['103:3:3'],
            arabic: 'آمَنُوا',
            transliteration: 'āmanū',
            meaning: 'they believed',
            root: 'أ م ن',
            segments: [
              { arabic: 'آمَنَ', role: 'verb', gloss: 'believed' },
              { arabic: 'ـوا', role: 'pronoun', gloss: 'they (plural)' },
            ],
            grammarNote:
              'The ending ـوا (-ū) marks "they" on past-tense verbs: آمَنُوا = "they believed".',
          },
        ],
        practice: [
          {
            id: 's1-l5-p1',
            places: ['103:2:1', '103:2:2'],
            prompt: 'What does إِنَّ signal at the start of an ayah?',
            arabic: 'إِنَّ الْإِنسَانَ',
            options: ['Emphasis: "Indeed / Truly"', 'A question', 'Negation'],
            answer: 0,
            explanation: 'إِنَّ (inna) emphasizes certainty: "Indeed, mankind...".',
          },
          {
            id: 's1-l5-p2',
            places: ['103:3:3'],
            prompt: 'What does the ending ـوا indicate on آمَنُوا?',
            arabic: 'آمَنُوا',
            options: ['They (plural)', 'I (singular)', 'You (singular)'],
            answer: 0,
            explanation: 'Past-tense verbs ending in ـوا (-ū) mean "they" performed the action.',
          },
          {
            id: 's1-l5-p3',
            prompt: 'Which verb means "he said"?',
            arabic: '____',
            options: ['كَانَ', 'قَالَ', 'فِي'],
            answer: 1,
            explanation: 'قَالَ (qāla, root ق و ل) means "he said".',
          },
        ],
        apply: {
          chapter: 103,
          verse: 2,
          verseKey: '103:2',
          caption: 'Al-ʿAṣr 103:2',
          translation: 'Indeed, mankind is in loss.',
          words: [
            { arabic: 'إِنَّ', gloss: 'Indeed', known: true },
            { arabic: 'الْإِنسَانَ', gloss: 'mankind', root: 'أ ن س', known: false },
            { arabic: 'لَفِي', gloss: 'is surely in', known: true },
            { arabic: 'خُسْرٍ', gloss: 'loss', root: 'خ س ر', known: false },
          ],
        },
        unlockedAyahs: [
          { chapter: 103, verse: 2, verseKey: '103:2', caption: 'Al-ʿAṣr 103:2' },
          { chapter: 103, verse: 3, verseKey: '103:3', caption: 'Al-ʿAṣr 103:3' },
        ],
      },
      ...LESSONS_2_TO_4,
    ],
  };
}
