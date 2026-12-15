import type { Chapter } from '../chapters';
import { w } from './make';

/**
 * The Ground (Level 0 of the Arabic Ladder, ADR 0022): reading and saying the Arabic script, for a
 * Learner who cannot read it yet. Letters are met with the vowel a so that each can be said.
 * Written fresh for Jariya. Plain Arabic for learning the language, NOT Quran.
 */
export const GROUND: readonly Chapter[] = [
  {
    id: 'g-01',
    teach: [
      'Arabic is written and read from right to left. It has 28 letters, and all of them are consonants. The short vowels are small marks above or below a letter.',
      'The small stroke above a letter is the vowel {a}. So بَ is {ba}. You will meet every letter with this stroke first, so that you can say it.',
      'Many letters share one shape and differ only in their dots. One dot below is بَ {ba}. Two dots above is تَ {ta}. Three dots above is ثَ {tha}, with the {th} of “think”.',
      'Two more letters use dots the same way: نَ {na} has one dot above, and يَ {ya} has two dots below.',
    ],
    words: [w('بَ', '{ba}'), w('تَ', '{ta}'), w('ثَ', '{tha}, as in “think”'), w('نَ', '{na}'), w('يَ', '{ya}')],
    examples: [w('بَ تَ ثَ', '{ba}, {ta}, {tha}'), w('نَ يَ', '{na}, {ya}'), w('ثَ بَ تَ', '{tha}, {ba}, {ta}')],
  },
  {
    id: 'g-02',
    teach: [
      'جَ is {ja}, with a dot inside its curve. Without the dot it is حَ: a strong, breathy {h} from deep in the throat. With the dot above it is خَ {kha}, like the {ch} in the Scottish word “loch”.',
      'دَ is {da}. Give it a dot and it is ذَ {dha}, with the {th} of “this”. (ثَ had the {th} of “think”.)',
      'رَ is {ra}, lightly rolled. Give it a dot and it is زَ {za}. These two drop below the line, while دَ and ذَ sit on it.',
    ],
    words: [
      w('جَ', '{ja}'),
      w('حَ', '{ḥa}, a strong breathy {h}'),
      w('خَ', '{kha}, as in “loch”'),
      w('دَ', '{da}'),
      w('ذَ', '{dha}, as in “this”'),
      w('رَ', '{ra}'),
      w('زَ', '{za}'),
    ],
    examples: [w('جَ حَ خَ', '{ja}, {ḥa}, {kha}'), w('دَ ذَ', '{da}, {dha}'), w('رَ زَ', '{ra}, {za}')],
  },
  {
    id: 'g-03',
    teach: [
      'سَ is {sa}. With three dots above it is شَ {sha}.',
      'Four letters are heavy twins of letters you know, said with the back of the tongue raised so that the {a} after them sounds darker. صَ is a heavy {s}, and with a dot it is ضَ, a heavy {d}.',
      'طَ is a heavy {t}, and with a dot it is ظَ, a heavy {dh}.',
      'عَ has no match in English: a tightening deep in the throat. With a dot it is غَ {gha}, a soft gargled sound like the French {r}.',
    ],
    words: [
      w('سَ', '{sa}'),
      w('شَ', '{sha}'),
      w('صَ', '{ṣa}, a heavy {s}'),
      w('ضَ', '{ḍa}, a heavy {d}'),
      w('طَ', '{ṭa}, a heavy {t}'),
      w('ظَ', '{ẓa}, a heavy {dh}'),
      w('عَ', '{ʿa}, from deep in the throat'),
      w('غَ', '{gha}, like the French {r}'),
    ],
    examples: [w('سَ شَ', '{sa}, {sha}'), w('صَ ضَ طَ ظَ', '{ṣa}, {ḍa}, {ṭa}, {ẓa}'), w('عَ غَ', '{ʿa}, {gha}')],
  },
  {
    id: 'g-04',
    teach: [
      'فَ is {fa}, with one dot above. With two dots it is قَ: a {k} said at the very back of the mouth.',
      'كَ is {ka}, لَ is {la} and مَ is {ma}.',
      'هَ is {ha}, the light {h} of “house”. (حَ was the strong one.) وَ is {wa}.',
      'أَ is {a} at the start of a word. Its tall stroke is called alif, and the small sign on it is hamzah: a catch in the throat, like the break in “uh-oh”. That makes all 28 letters.',
    ],
    words: [
      w('فَ', '{fa}'),
      w('قَ', '{qa}, a {k} from the back of the mouth'),
      w('كَ', '{ka}'),
      w('لَ', '{la}'),
      w('مَ', '{ma}'),
      w('هَ', '{ha}, a light {h}'),
      w('وَ', '{wa}'),
      w('أَ', '{a}, on the tall stroke alif'),
    ],
    examples: [w('فَ قَ', '{fa}, {qa}'), w('كَ لَ مَ', '{ka}, {la}, {ma}'), w('هَ وَ أَ', '{ha}, {wa}, {a}')],
  },
  {
    id: 'g-05',
    teach: [
      'In a word, letters join to the letter after them, as in handwriting. A letter keeps its dots and its main stroke, and loses its tail unless it comes last. بـ ـبـ ـب are one letter: at the start, in the middle and at the end of a word.',
      'So كَ تَ بَ joined is كَتَبَ, “he wrote”. Read it right to left: {ka-ta-ba}.',
      'Six letters never join to the letter after them: alif, and دَ ذَ رَ زَ وَ. The next letter starts afresh, so a word can have a small gap inside it: دَرَسَ is {da-ra-sa}, “he studied”.',
      'A few letters change more than the others. In the middle of a word عَ is written ـعـ and هَ is written ـهـ. At the start, هَ is written هـ and كَ is written كـ.',
      'Two shapes come only at the end of a word. ـة is a {t} that ends most feminine words; when you stop on it, it sounds like {h}. ـى is a long {ā} written without dots.',
    ],
    words: [
      w('كَتَبَ', '{kataba}: he wrote'),
      w('دَرَسَ', '{darasa}: he studied'),
      w('ذَهَبَ', '{dhahaba}: he went'),
      w('جَلَسَ', '{jalasa}: he sat'),
      w('خَرَجَ', '{kharaja}: he went out'),
      w('فَتَحَ', '{fataḥa}: he opened'),
    ],
    examples: [w('كَتَبَ', '{ka-ta-ba}: he wrote'), w('ذَهَبَ', '{dha-ha-ba}: he went'), w('جَلَسَ', '{ja-la-sa}: he sat')],
  },
  {
    id: 'g-06',
    teach: [
      'You know the stroke above a letter: بَ is {ba}. The stroke above is called fatha. The same stroke below the letter is the vowel {i}, and is called kasra: بِ is {bi}.',
      'A small loop above the letter is the vowel {u}, and is called damma: بُ is {bu}. Later steps show these marks as ـَ ـِ ـُ, each drawn on a short line.',
      'One word can carry all three. كُتِبَ is {ku-ti-ba}, “it was written”. Change the marks and the meaning changes: كَتَبَ is “he wrote”.',
      'Most books and signs leave these marks out. On the ladder every word carries them, so you always know how to say it.',
    ],
    words: [
      w('بِ', '{bi}'),
      w('بُ', '{bu}'),
      w('سَمِعَ', '{samiʿa}: he heard'),
      w('شَرِبَ', '{shariba}: he drank'),
      w('حَسُنَ', '{ḥasuna}: it was good'),
      w('كَبُرَ', '{kabura}: it grew big'),
      w('كُتِبَ', '{kutiba}: it was written'),
    ],
    examples: [w('سَمِعَ', '{sa-mi-ʿa}: he heard'), w('شَرِبَ', '{sha-ri-ba}: he drank'), w('كُتِبَ', '{ku-ti-ba}: it was written')],
  },
  {
    id: 'g-07',
    teach: [
      'A small circle above a letter means that no vowel follows it. The letter closes the syllable. مِنْ is {min}, which means “from”.',
      'كَمْ is {kam}, “how many?”. هَلْ is {hal}, which opens a yes-or-no question. نَعَمْ is {naʿam}, “yes”.',
      'The circle can come in the middle of a word too. أَنْتَ is {an-ta}, “you”. ذَهَبْتُ is {dha-hab-tu}, “I went”.',
    ],
    words: [
      w('مِنْ', '{min}: from'),
      w('كَمْ', '{kam}: how many?'),
      w('هَلْ', '{hal}: opens a yes-or-no question'),
      w('نَعَمْ', '{naʿam}: yes'),
      w('أَنْتَ', '{anta}: you (to a man)'),
      w('ذَهَبْتُ', '{dhahabtu}: I went'),
      w('ذَهَبْتَ', '{dhahabta}: you went (to a man)'),
    ],
    examples: [
      w('هَلْ ذَهَبْتَ؟', 'Did you go?'),
      w('نَعَمْ، ذَهَبْتُ.', 'Yes, I went.'),
      w('هَلْ كَتَبْتَ؟ نَعَمْ، كَتَبْتُ.', 'Did you write? Yes, I wrote.'),
    ],
  },
  {
    id: 'g-08',
    teach: [
      'A short vowel is quick. To hold it about twice as long, a letter is written after it. The stroke for {a} followed by alif is a long {ā}: قَالَ is {qāla}, “he said”, and لَا is {lā}, “no”.',
      'The vowel {i} followed by the letter of يَ, with no mark of its own, is a long {ī}: فِي is {fī}, “in”.',
      'The vowel {u} followed by the letter of وَ, with no mark of its own, is a long {ū}: يَقُولُ is {ya-qū-lu}, “he says”.',
      'After the vowel {a}, those two letters glide instead. لَيْسَ is {lay-sa}, “is not”, and أَوْ is {aw}, “or”.',
    ],
    words: [
      w('قَالَ', '{qāla}: he said'),
      w('كَانَ', '{kāna}: he was'),
      w('لَا', '{lā}: no'),
      w('فِي', '{fī}: in'),
      w('أَبِي', '{abī}: my father'),
      w('يَقُولُ', '{yaqūlu}: he says'),
      w('أَبُوكَ', '{abūka}: your father'),
      w('لَيْسَ', '{laysa}: is not'),
      w('أَوْ', '{aw}: or'),
    ],
    examples: [
      w('قَالَ أَبِي: لَا.', 'My father said: No.'),
      w('يَقُولُ أَبُوكَ: نَعَمْ.', 'Your father says: Yes.'),
      w('نَعَمْ أَوْ لَا؟', 'Yes or no?'),
    ],
  },
  {
    id: 'g-09',
    teach: [
      'A vowel mark written twice at the end of a noun adds an {n} sound. بٌ is {bun}, بٍ is {bin}, and بًا is {ban}. This is called tanwīn, and it often means “a”: بَيْتٌ is {baytun}, “a house”.',
      'The {an} ending is written with an extra alif: كِتَابًا is {kitāban}. Reading on, that alif is not held as a long vowel.',
      'Which of the three a word takes depends on the job it does in its sentence. Level 1 teaches that from its first step. For now, read what you see: كِتَابٌ is {kitābun}, كِتَابٍ is {kitābin}, كِتَابًا is {kitāban}.',
      'When Arabic speakers pause after a word, they leave {un} and {in} unsaid, and say {an} as a long {ā}. The voice on the ladder says the ending on single words, so that you can hear it.',
    ],
    words: [
      w('بَيْتٌ', '{baytun}: a house'),
      w('كِتَابٌ', '{kitābun}: a book'),
      w('قَلَمٌ', '{qalamun}: a pen'),
      w('بَابٌ', '{bābun}: a door'),
      w('كِتَابٍ', '{kitābin}: a book, with the {in} ending'),
      w('كِتَابًا', '{kitāban}: a book, with the {an} ending'),
    ],
    examples: [w('بَيْتٌ', '{bay-tun}: a house'), w('قَلَمٍ', '{qa-la-min}: a pen'), w('بَابًا', '{bā-ban}: a door')],
  },
  {
    id: 'g-10',
    teach: [
      'A small w-shaped mark above a letter means the letter is said twice: once to close a syllable, and once to open the next. دَرَّسَ is {dar-ra-sa}, “he taught”. With a single {r}, دَرَسَ is “he studied”.',
      'The vowel of the doubled letter is written with the mark: {a} and {u} above it, and {i} just under it. مُدَرِّسٌ is {mu-dar-ri-sun}, “a teacher”.',
      'After {al}, “the”, some letters are doubled and the {l} is not said: الشَّمْسُ is {ash-shamsu}, “the sun”. Level 1 comes back to this.',
      'You can now sound out almost every Arabic word on the ladder. Level 1 gives the sound of the few that are written in a special way.',
    ],
    words: [
      w('دَرَّسَ', '{darrasa}: he taught'),
      w('مُدَرِّسٌ', '{mudarrisun}: a teacher'),
      w('أُمٌّ', '{ummun}: a mother'),
      w('جَدٌّ', '{jaddun}: a grandfather'),
      w('سُكَّرٌ', '{sukkarun}: sugar'),
      w('الشَّمْسُ', '{ash-shamsu}: the sun'),
    ],
    examples: [w('دَرَسَ', '{da-ra-sa}: he studied'), w('دَرَّسَ', '{dar-ra-sa}: he taught'), w('أُمٌّ', '{um-mun}: a mother')],
  },
];
