import { meaning, pick, say, type Raw } from './make';

/** Ladder Practice for the Ground: reading the script. Jariya's own lines, NOT Quran. */
export const GROUND_PRACTICE: Record<string, readonly Raw[]> = {
  'g-01': [
    say('بَ', ['ba', 'ta', 'na'], 0, 'One dot below: بَ, {ba}.'),
    pick('Which one is {ta}?', ['تَ', 'بَ', 'ثَ'], 0, 'Two dots above: تَ.'),
    say('ثَ', ['tha', 'ta', 'ya'], 0, 'Three dots above: ثَ, with the {th} of “think”.'),
    pick('Which one is {na}?', ['نَ', 'تَ', 'يَ'], 0, 'One dot above: نَ.'),
    say('يَ', ['ya', 'ba', 'na'], 0, 'Two dots below: يَ.'),
  ],
  'g-02': [
    say('جَ', ['ja', 'kha', 'ḥa'], 0, 'The dot inside the curve: جَ, {ja}.'),
    pick('Which one is {kha}, as in “loch”?', ['خَ', 'حَ', 'جَ'], 0, 'The dot above: خَ.'),
    say('ذَ', ['dha', 'da', 'za'], 0, 'دَ with a dot is ذَ, with the {th} of “this”.'),
    pick('Which one is {ra}?', ['رَ', 'زَ', 'دَ'], 0, 'رَ has no dot and drops below the line.'),
    say('حَ', ['ḥa', 'ja', 'kha'], 0, 'No dot at all: حَ, the strong breathy {h}.'),
  ],
  'g-03': [
    say('شَ', ['sha', 'sa', 'ṣa'], 0, 'سَ with three dots is شَ.'),
    pick('Which one is the heavy {s}?', ['صَ', 'سَ', 'ضَ'], 0, 'صَ is the heavy {s}. With a dot it becomes ضَ, the heavy {d}.'),
    say('طَ', ['ṭa', 'ẓa', 'ta'], 0, 'طَ is the heavy {t}. With a dot it is ظَ.'),
    pick('Which one is {gha}?', ['غَ', 'عَ', 'خَ'], 0, 'عَ with a dot is غَ.'),
    say('ضَ', ['ḍa', 'ṣa', 'ẓa'], 0, 'صَ with a dot: ضَ, the heavy {d}.'),
  ],
  'g-04': [
    say('قَ', ['qa', 'fa', 'ka'], 0, 'Two dots: قَ, said at the back of the mouth. One dot is فَ.'),
    pick('Which one is {la}?', ['لَ', 'كَ', 'أَ'], 0, 'لَ is {la}.'),
    say('مَ', ['ma', 'wa', 'ha'], 0, 'مَ is {ma}.'),
    pick('Which one is the light {h} of “house”?', ['هَ', 'حَ', 'خَ'], 0, 'هَ is the light {h}. حَ is the strong one.'),
    say('وَ', ['wa', 'fa', 'ra'], 0, 'وَ is {wa}.'),
  ],
  'g-05': [
    say('كَتَبَ', ['kataba', 'kabata', 'takaba'], 0, 'Right to left: {ka}, {ta}, {ba}.'),
    pick('Which word is {dhahaba}?', ['ذَهَبَ', 'دَرَسَ', 'جَلَسَ'], 0, 'It starts with ذَ, which does not join on, so هَ takes its starting shape هـ, then بَ.'),
    pick('In which word do all the letters join?', ['جَلَسَ', 'دَرَسَ', 'خَرَجَ'], 0, 'دَ and رَ never join to the letter after them.'),
    say('فَتَحَ', ['fataḥa', 'qataḥa', 'fatakha'], 0, 'One dot on the first letter: فَ. No dot on the last: حَ.'),
    say('خَرَجَ', ['kharaja', 'jaraḥa', 'ḥaraja'], 0, 'It starts with خَ and ends with جَ.'),
  ],
  'g-06': [
    say('بِ', ['bi', 'ba', 'bu'], 0, 'The stroke below the letter is the vowel {i}.'),
    pick('Which one is {bu}?', ['بُ', 'بَ', 'بِ'], 0, 'The small loop above is the vowel {u}.'),
    say('شَرِبَ', ['shariba', 'sharaba', 'shuriba'], 0, 'The middle letter has the stroke below it: {ri}.'),
    say('كُتِبَ', ['kutiba', 'kataba', 'katiba'], 0, '{ku}, {ti}, {ba}: “it was written”.'),
    say('حَسُنَ', ['ḥasuna', 'ḥasana', 'ḥusina'], 0, 'The middle letter has the loop above it: {su}.'),
  ],
  'g-07': [
    say('مِنْ', ['min', 'mina', 'man'], 0, 'The circle means no vowel follows the last letter.'),
    pick('Which one is {kam}?', ['كَمْ', 'كَمَ', 'كُمْ'], 0, '{ka} with a closing {m}: كَمْ.'),
    say('ذَهَبْتُ', ['dhahabtu', 'dhahabatu', 'dhahabta'], 0, 'The circle closes {hab}, and the last letter has the vowel {u}.'),
    say('أَنْتَ', ['anta', 'anata', 'anti'], 0, '{an}, then {ta}.'),
    meaning('نَعَمْ', ['yes', 'no', 'from'], 0, 'نَعَمْ is “yes”.'),
  ],
  'g-08': [
    say('قَالَ', ['qāla', 'qala', 'qīla'], 0, 'The alif after the vowel {a} makes it long: {qā}.'),
    say('فِي', ['fī', 'fi', 'fay'], 0, 'The vowel {i} followed by its letter is a long {ī}.'),
    pick('Which one is {yaqūlu}?', ['يَقُولُ', 'يَقُلْ', 'يَقِيلُ'], 0, 'The vowel {u} followed by its letter is a long {ū}.'),
    say('لَيْسَ', ['laysa', 'līsa', 'lāsa'], 0, 'After the vowel {a}, the letter glides: {lay}.'),
    meaning('أَبُوكَ', ['your father', 'my father', 'he said'], 0, 'أَبُوكَ is “your father”. أَبِي is “my father”.'),
  ],
  'g-09': [
    say('كِتَابٌ', ['kitābun', 'kitābin', 'kitāban'], 0, 'Two loops above: {un}.'),
    say('قَلَمٍ', ['qalamin', 'qalamun', 'qalami'], 0, 'Two strokes below: {in}.'),
    pick('Which one is {bāban}?', ['بَابًا', 'بَابٌ', 'بَابٍ'], 0, 'Two strokes above, with the extra alif: {an}.'),
    meaning('بَيْتٌ', ['a house', 'a door', 'a book'], 0, 'بَيْتٌ is “a house”.'),
    say('بَيْتًا', ['baytan', 'baytin', 'baytun'], 0, 'Two marks above are {an}. Reading on, the alif after them is not held.'),
  ],
  'g-10': [
    say('دَرَّسَ', ['darrasa', 'darasa', 'dārasa'], 0, 'The mark doubles the {r}: {dar-ra-sa}.'),
    pick('Which one is {sukkarun}, “sugar”?', ['سُكَّرٌ', 'سُكَرٌ', 'سَكَّرَ'], 0, '{su}, then a doubled {k}, then {run}.'),
    say('مُدَرِّسٌ', ['mudarrisun', 'mudarisun', 'madrasun'], 0, 'The doubled {r} has the vowel {i}: {mu-dar-ri-sun}.'),
    meaning('أُمٌّ', ['a mother', 'a grandfather', 'a teacher'], 0, 'أُمٌّ is “a mother”.'),
    say('الشَّمْسُ', ['ash-shamsu', 'al-shamsu', 'ash-shamu'], 0, 'After {al} the {sh} is doubled and the {l} is not said.'),
  ],
};
