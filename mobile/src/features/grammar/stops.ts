/**
 * Look closer (ADR 0012): each grammar idea is taught at one Stop, a real ayah drawn from the
 * Mushaf. A Stop holds no Quran Arabic at all — only a verse key and Quran Foundation word
 * positions. The ayah, its words and their meanings are fetched from Quran Foundation and drawn
 * in the printed Mushaf's font. The only Arabic here is the grammar term (`termAr`), shown in the
 * plain Arabic UI font, never in a Mushaf face.
 *
 * `graded: true` only for Stops whose Compare questions are curated bank items. Every other Stop
 * is a draft: shown with "Not yet reviewed by a scholar" and never graded, until a scholar
 * signs it off.
 *
 * Text is English for now. A Stop with no `ha` text shows the English with "Hausa coming".
 */

import { ROUTE_STOPS } from './routeStops';

/** The gallery's rooms on Grammar Home. */
export type GalleryRoom = 'fatihah' | 'doing' | 'things' | 'little';
/** 'route' holds the Madinah Route's own Stops (ADR 0013); they are reached from the route, not a room. */
export type RoomId = GalleryRoom | 'route';

export interface StopText {
  /** The Malam's question about the meaning. Answered by tapping a word. */
  question: string;
  /** What the spotlight shows once the word is found. */
  light: string;
  /** The plain name of the idea. */
  name: string;
  /** The English term. */
  term: string;
  /** One sentence that says the rule plainly. */
  rule: string;
}

export interface Stop {
  id: string;
  verseKey: string;
  /** QF word positions that answer the question (any one of them is right). */
  answer: readonly number[];
  /** QF word positions the answer leans on (the word described, the action done), lit second. */
  partner?: readonly number[];
  topic: string;
  room: RoomId;
  graded: boolean;
  /** Curated bank items asked after the Stop (graded Stops only). */
  itemIds: readonly string[];
  /** The grammar term in Arabic, set in the UI font. */
  termAr: string;
  text: { en: StopText; ha?: StopText };
  /** QF transliteration of each answer word, checked by a test against the live text. */
  witness?: readonly string[];
}

export const ROOMS: readonly GalleryRoom[] = ['fatihah', 'doing', 'things', 'little'];

const GALLERY_STOPS: readonly Stop[] = [
  // Room 1: Al-Fātiḥah. Curated: its Compare questions are bank items that were reviewed.
  {
    id: 'fatihah-praise',
    verseKey: '1:2',
    answer: [1],
    topic: 'nominal-sentence',
    room: 'fatihah',
    graded: true,
    itemIds: ['nominal-sentence.06', 'cases.10'],
    termAr: 'جملة اسمية',
    text: {
      en: {
        question: 'This ayah is about praise. Tap the word that means “all praise”.',
        light: 'The ayah starts with a thing, all praise, then says something about it: it belongs to Allah.',
        name: 'A sentence about a thing',
        term: 'Nominal sentence · jumla ismiyya',
        rule: 'It starts with a thing and then says something about it. It needs no action word.',
      },
      ha: {
        question: 'Wannan ayar game da yabo ce. Taɓa kalmar da ke nufin “dukkan yabo”.',
        light: 'Ayar ta fara da wani abu, dukkan yabo, sannan ta faɗi wani abu game da shi: na Allah ne.',
        name: 'Jimla game da wani abu',
        term: 'Jimlar suna · jumla ismiyya',
        rule: 'Tana farawa da wani abu, sannan ta faɗi wani abu game da shi. Ba ta buƙatar kalmar aiki.',
      },
    },
  },
  {
    id: 'fatihah-we',
    verseKey: '1:5',
    answer: [2],
    topic: 'verb-tenses',
    room: 'fatihah',
    graded: true,
    itemIds: ['word-types.13', 'verb-tenses.11'],
    termAr: 'فعل مضارع',
    text: {
      en: {
        question: 'Who is doing the worshipping? Tap the word that says it.',
        light: 'One word holds both the action and who does it: “we worship”.',
        name: 'An action word that says who',
        term: 'Present verb · fiʿl muḍāriʿ',
        rule: 'A present action word shows who does it by the letter at its start. Here the n- at its start shows “we”: we worship.',
      },
      ha: {
        question: 'Su waye ke yin bauta? Taɓa kalmar da ke faɗin haka.',
        light: 'Kalma ɗaya tana ɗauke da aikin da kuma masu yinsa: “muna bauta”.',
        name: 'Kalmar aiki da ke faɗin wa ke yi',
        term: "Fi'ili na yanzu · fiʿl muḍāriʿ",
        rule: 'Kalmar aiki ta yanzu tana nuna wa ke yin aikin da harafin farkonta. A nan n- a farkonta yana nuna “mu”: muna bauta.',
      },
    },
  },
  {
    id: 'fatihah-straight',
    verseKey: '1:6',
    answer: [3],
    partner: [2],
    topic: 'naat',
    room: 'fatihah',
    graded: true,
    itemIds: ['naat.11', 'cases.02'],
    termAr: 'نعت',
    text: {
      en: {
        question: 'Which path? Tap the word that describes it.',
        light: '“The straight” walks behind “the path” and wears the same ending.',
        name: 'A describing word walks behind',
        term: 'Adjective · naʿt',
        rule: 'A describing word comes after the word it describes, and its ending matches that word’s ending.',
      },
      ha: {
        question: 'Wace hanya? Taɓa kalmar da ke siffanta ta.',
        light: '“Madaidaiciya” tana bin bayan “hanya”, da ƙarshe iri ɗaya.',
        name: 'Kalmar siffa tana bin baya',
        term: 'Siffa · naʿt',
        rule: 'Kalmar siffa tana zuwa bayan kalmar da take siffantawa, kuma ƙarshenta yana daidai da na wannan kalmar.',
      },
    },
  },

  // Room 2: who does what. Drafts, not graded.
  {
    id: 'past-created',
    verseKey: '96:2',
    answer: [1],
    topic: 'verb-tenses',
    room: 'doing',
    graded: false,
    itemIds: [],
    termAr: 'فعل ماضٍ',
    text: {
      en: {
        question: 'What did He do? Tap the action.',
        light: '“He created”: the action is already done.',
        name: 'A finished action',
        term: 'Past verb · fiʿl māḍī',
        rule: 'A past action word tells of something already done. Who did it can sit inside the word: here, “He”.',
      },
    },
  },
  {
    id: 'command-read',
    verseKey: '96:1',
    answer: [1],
    topic: 'verb-tenses',
    room: 'doing',
    graded: false,
    itemIds: [],
    termAr: 'فعل أمر',
    text: {
      en: {
        question: 'What is the Prophet told to do? Tap it.',
        light: '“Read”: the word tells him to do it.',
        name: 'A command',
        term: 'Command verb · fiʿl amr',
        rule: 'A command word tells someone to do something.',
      },
    },
  },
  {
    id: 'present-entering',
    verseKey: '110:2',
    answer: [3],
    topic: 'verb-tenses',
    room: 'doing',
    graded: false,
    itemIds: [],
    termAr: 'فعل مضارع',
    text: {
      en: {
        question: 'What are the people doing? Tap it.',
        light: '“Entering”: the action is still going on.',
        name: 'An action still going on',
        term: 'Present verb · fiʿl muḍāriʿ',
        rule: 'A present action word tells of something happening, not finished.',
      },
    },
  },
  {
    id: 'future-recite',
    verseKey: '87:6',
    answer: [1],
    topic: 'verb-tenses',
    room: 'doing',
    graded: false,
    itemIds: [],
    termAr: 'السين + فعل مضارع',
    text: {
      en: {
        question: 'Which word is a promise of something to come? Tap it.',
        light: '“We will make you recite”: a promise for the future.',
        name: 'An action still to come',
        term: 'Future · sa- + present verb',
        rule: 'A present action word with sa- in front of it points to the future.',
      },
    },
  },
  {
    id: 'doer-earth',
    verseKey: '99:2',
    answer: [2],
    partner: [1],
    topic: 'verbal-sentence',
    room: 'doing',
    graded: false,
    itemIds: [],
    termAr: 'فاعل',
    text: {
      en: {
        question: 'Who brings forth? Tap the one doing it.',
        light: '“The earth” does the action that comes before it.',
        name: 'The doer',
        term: 'Doer · fāʿil',
        rule: 'When a sentence starts with an action, the doer comes after it. Its ending is usually -u.',
      },
    },
  },
  {
    id: 'object-burdens',
    verseKey: '99:2',
    answer: [3],
    partner: [1],
    topic: 'verbal-sentence',
    room: 'doing',
    graded: false,
    itemIds: [],
    termAr: 'مفعول به',
    text: {
      en: {
        question: 'What does the earth bring forth? Tap it.',
        light: '“Its burdens” receive the action.',
        name: 'The one the action is done to',
        term: 'Object · mafʿūl bihi',
        rule: 'The word that receives the action usually ends in -a.',
      },
    },
  },

  // Room 3: names and how they join. Drafts, not graded.
  {
    id: 'idafa-king',
    verseKey: '114:2',
    answer: [2],
    partner: [1],
    topic: 'idafa',
    room: 'things',
    graded: false,
    itemIds: [],
    termAr: 'إضافة',
    text: {
      en: {
        question: 'King of whom? Tap the word that answers.',
        light: '“King” and “of mankind” are joined: the second says whose.',
        name: 'Two nouns joined by “of”',
        term: 'Possession · iḍāfa',
        rule: 'Two nouns side by side can mean “the first of the second”. The second usually ends in -i.',
      },
    },
  },
  {
    id: 'khabar-better',
    verseKey: '97:3',
    answer: [3],
    partner: [1],
    topic: 'nominal-sentence',
    room: 'things',
    graded: false,
    itemIds: [],
    termAr: 'خبر',
    text: {
      en: {
        question: 'What is said about the Night of Power? Tap it.',
        light: 'The ayah names a thing, the Night of Power, then says what it is: better.',
        name: 'What is said about the thing',
        term: 'Predicate · khabar',
        rule: 'A sentence can name a thing first, then say something about it. The word that says it is the predicate.',
      },
    },
  },
  {
    id: 'naat-flowing',
    verseKey: '88:12',
    answer: [3],
    partner: [2],
    topic: 'naat',
    room: 'things',
    graded: false,
    itemIds: [],
    termAr: 'نعت',
    text: {
      en: {
        question: 'What kind of spring? Tap the describing word.',
        light: '“Flowing” walks behind “a spring”, with the same ending.',
        name: 'A describing word walks behind',
        term: 'Adjective · naʿt',
        rule: 'A describing word comes after the word it describes, and its ending matches that word’s ending.',
      },
    },
  },
  {
    id: 'dual-eyes',
    verseKey: '90:8',
    answer: [4],
    topic: 'number',
    room: 'things',
    graded: false,
    itemIds: [],
    termAr: 'مثنى',
    text: {
      en: {
        question: 'How many eyes? Tap the word that tells you.',
        light: '“Two eyes”: the ending itself says two.',
        name: 'Exactly two',
        term: 'Dual · muthannā',
        rule: 'An ending like -ayni or -āni means exactly two of something.',
      },
    },
  },
  {
    id: 'indefinite-clot',
    verseKey: '96:2',
    answer: [4],
    topic: 'definite-indefinite',
    room: 'things',
    graded: false,
    itemIds: [],
    termAr: 'نكرة',
    text: {
      en: {
        question: 'Which word is “a” something, not “the” something? Tap it.',
        light: '“A clinging substance”: its double ending says “a”.',
        name: '“A”, not “the”',
        term: 'Indefinite noun · nakira',
        rule: 'A double ending (-un, -an, -in) usually shows “a” something. Al- at the start shows “the”.',
      },
    },
  },

  // Room 4: little words that steer. Drafts, not graded.
  {
    id: 'preposition-in',
    verseKey: '97:1',
    answer: [3],
    partner: [4],
    topic: 'prepositions',
    room: 'little',
    graded: false,
    itemIds: [],
    termAr: 'حرف جر',
    text: {
      en: {
        question: 'When was it sent down? Tap the little word “in”.',
        light: '“In” points to the time: the Night.',
        name: 'A little word that points',
        term: 'Preposition · ḥarf jarr',
        rule: 'A preposition ties a noun to the rest of the sentence, here to a time. The noun after it usually ends in -i.',
      },
    },
  },
  {
    id: 'inna-indeed',
    verseKey: '103:2',
    answer: [1],
    partner: [2],
    topic: 'inna-sisters',
    room: 'little',
    graded: false,
    itemIds: [],
    termAr: 'إنّ',
    text: {
      en: {
        question: 'Which word makes this a firm statement? Tap “indeed”.',
        light: '“Indeed” makes what follows firm.',
        name: '“Indeed”',
        term: 'Inna · inna wa akhawātuhā',
        rule: 'Inna makes a statement firm. The noun it governs usually ends in -a.',
      },
    },
  },
];

export const STOPS: readonly Stop[] = [...GALLERY_STOPS, ...ROUTE_STOPS];

export const stopById = (id: string): Stop | undefined => STOPS.find((s) => s.id === id);

/** The Stop taught inside an Ayah Lesson on this ayah, if any (Al-Fātiḥah only). */
export const lessonStopFor = (verseKey: string | null | undefined): Stop | undefined =>
  verseKey ? STOPS.find((s) => s.room === 'fatihah' && s.verseKey === verseKey) : undefined;

export const stopsInRoom = (room: RoomId): Stop[] => STOPS.filter((s) => s.room === room);

/** QF location of a position in the Stop's ayah. */
export const stopLocation = (stop: Stop, position: number) => `${stop.verseKey}:${position}`;

/** The Stop's text in the Learner's language, and whether it fell back to English. */
export function stopText(stop: Stop, lang: string): { text: StopText; fallback: boolean } {
  if (lang === 'en') return { text: stop.text.en, fallback: false };
  if (lang === 'ha' && stop.text.ha) return { text: stop.text.ha, fallback: false };
  return { text: stop.text.en, fallback: true };
}
