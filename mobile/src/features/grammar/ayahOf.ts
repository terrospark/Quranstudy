/**
 * The real ayah a rung ends in (ADR 0029). References only: the ayah, its words and their meanings
 * come from Quran Foundation when the page opens, and are drawn from the Mushaf. `find` is what the
 * Learner looks for, in English and never a translation of the ayah; `words` are the positions of
 * every word that answers it, so a right tap is never refused.
 *
 * Chosen by hand, mostly from surahs Learners already recite in prayer, and each position checked
 * against Quran Foundation's words. A teacher still has to read the `find` lines.
 */
export interface AyahOf {
  verseKey: string;
  words: readonly number[];
  find: string;
}

const a = (verseKey: string, words: readonly number[], find: string): AyahOf => ({ verseKey, words, find });

export const AYAH_OF: Readonly<Record<string, AyahOf>> = {
  // The Ground: one word the Learner can now read.
  'g-07': a('88:1', [1], 'the word hal, with a letter that has no vowel'),
  'g-08': a('109:2', [1], 'the word lā, with its long vowel'),
  'g-09': a('83:9', [1], 'the word for a book, with its -un ending'),
  'g-10': a('91:1', [1], 'the word for the sun, with its doubled letter'),

  // Level 1
  'b1-01': a('106:3', [3], 'the word for “this”'),
  'b1-02': a('107:2', [1], 'the word for “that”'),
  'b1-03': a('55:5', [1, 2], 'the sun and the moon'),
  'b1-04a': a('112:1', [2], 'the word for “he”'),
  'b1-04b': a('88:21', [3], 'the word for “you”'),
  'b1-05': a('97:1', [4, 5], 'the two nouns joined together'),
  'b1-06': a('1:2', [2], 'the word that begins with li- (for, belonging to)'),
  'b1-07': a('20:17', [2], 'the word for “that”, for a feminine thing'),
  'b1-08': a('36:4', [1], 'the word for “on”'),
  'b1-09': a('1:6', [2, 3], 'the naming word and the word that describes it'),
  'b1-10': a('20:30', [2], 'the word for “my brother”'),
  'b1-11': a('88:12', [1], 'the word for “in it”'),
  'b1-12': a('104:7', [1], 'the word for “which”, for a feminine noun'),
  'b1-13': a('56:11', [1], 'the word for “those”'),
  'b1-14': a('109:3', [2], 'the word for “you”, said to many'),
  'b1-15': a('79:30', [2], 'the word for “after”'),
  'b1-16': a('100:1', [1], 'the plural in -āt'),
  'b1-17': a('98:3', [2], 'the plural of kitāb (a book)'),
  'b1-18': a('55:46', [5], 'the word that ends in -āni: two of a thing'),
  'b1-19': a('56:7', [3], 'the word for “three”'),
  'b1-20': a('89:2', [2], 'the word for “ten”'),
  'b1-22': a('87:19', [2, 3], 'the two names'),
  'b1-23': a('37:109', [3], 'the name that ends in -a after ʿalā'),

  // Level 2
  'b2-01': a('94:6', [1], 'the word inna'),
  'b2-02': a('95:8', [1], 'the word that holds laysa'),
  'b2-03': a('96:3', [3], 'the word with the shape of akbar'),
  'b2-04': a('96:2', [1], 'the action: He did it, in the past'),
  'b2-05': a('99:2', [2], 'the doer, with its -u ending'),
  'b2-06': a('20:25', [1], 'the word for “he said”'),
  'b2-07': a('75:38', [2], 'the word for “he was”'),
  'b2-08': a('94:4', [1], 'the action that ends in -nā (we)'),
  'b2-09': a('70:23', [1], 'the word for “those who”'),
  'b2-10': a('114:5', [2], 'the action going on now, that begins with ya-'),
  'b2-11': a('109:2', [2], 'the action that begins with a- (I)'),
  'b2-12': a('1:5', [2, 4], 'the two actions that begin with na- (we)'),
  'b2-13': a('102:3', [3], 'the action for “you”, said to many'),
  'b2-14': a('96:1', [1], 'the action someone is told to do'),
  'b2-15': a('93:9', [3, 4], 'the two words that say “do not”'),
  'b2-16': a('85:16', [3], 'the word yurīdu'),
  'b2-17': a('4:28', [3, 4], 'the word an, and the action after it that now ends in -a'),
  'b2-18': a('105:5', [2], 'the word that begins with ka- (like)'),
  'b2-19': a('18:67', [3], 'the word lan (will not)'),
  'b2-20': a('90:8', [4], 'the word that ends in -ayni: two of a thing'),
  'b2-21': a('112:3', [1, 3], 'lam (did not), both times'),
  'b2-22': a('94:1', [2], 'the action that lost its last vowel'),
  'b2-23': a('83:6', [5], 'the plural in -īna'),
  'b2-24': a('97:3', [5], 'the word for “a thousand”'),
  'b2-25': a('68:29', [5], 'the word for “we were”'),
  'b2-26': a('94:2', [1], 'the action from waḍaʿa, with -nā (we)'),
  'b2-27': a('113:1', [1], 'the word that tells you to say'),
  'b2-28': a('110:2', [1], 'the action from raʾā (he saw)'),
  'b2-29': a('83:4', [2], 'the word yaẓunnu (he thinks)'),
  'b2-30': a('55:6', [3], 'the action that two do, ending in -āni'),
  'b2-31': a('89:27', [2, 3], 'the naming word and the word that matches it'),

  // Level 3
  'b3-01': a('87:1', [4], 'the word whose ending does not show'),
  'b3-02': a('79:15', [1], 'the word that turns it into a question'),
  'b3-03': a('88:17', [6], 'the action with no doer named'),
  'b3-04': a('56:78', [3], 'the word with the shape of maktūb'),
  'b3-05': a('36:26', [1], 'the word for “it was said”'),
  'b3-06': a('73:9', [2, 3], 'the east and the west'),
  'b3-07': a('55:7', [4], 'the word for “the balance”'),
  'b3-08': a('19:12', [1], 'the one who is being called'),
  'b3-09': a('2:46', [4], 'the plural whose n has fallen away'),
  'b3-10': a('2:184', [26, 27], 'the two words that mean “to fast”'),
  'b3-11': a('109:6', [3], 'the word for “and for me”'),
  'b3-12': a('102:5', [2], 'the word law'),
  'b3-13': a('106:3', [1], 'the action that says “let them”'),
  'b3-14': a('110:1', [1], 'the word for “when”'),
  'b3-15': a('99:7', [1], 'the word for “whoever”'),
  'b3-16': a('96:4', [2], 'the word for “He taught”'),
  'b3-17': a('79:31', [1], 'the word for “He brought out”'),
  'b3-18': a('95:4', [1], 'the word laqad'),
  'b3-19': a('19:3', [2], 'the action with a long ā after its first letter'),
  'b3-20': a('87:14', [4], 'the action with the shape of taʿallama'),
  'b3-21': a('78:1', [2], 'the action people do with one another'),
  'b3-22': a('82:1', [3], 'the action with the shape of inkasara'),
  'b3-23': a('11:122', [1], 'the action that tells many people to wait'),
  'b3-24': a('3:107', [3], 'the action that says they turned white'),
  'b3-25': a('110:3', [4], 'the action from istaghfara'),
  'b3-26': a('99:1', [2], 'the action built from four letters'),
  'b3-27': a('1:5', [1, 3], 'the pronoun that stands alone, both times'),
  'b3-28': a('70:5', [2], 'the action named again'),
  'b3-29': a('2:207', [6], 'the word that gives the reason: seeking'),
  'b3-30': a('41:33', [3], 'the word that makes clear: better in what?'),
  'b3-31': a('89:28', [4, 5], 'the two words that tell the state someone is in'),
  'b3-32': a('103:3', [1], 'the word for “except”'),
  'b3-33': a('102:8', [2], 'the action made strong with -nna'),
  'b3-34': a('105:3', [4], 'the plural that takes no n'),
};

/** Rungs with no ayah: the first letters, the vowels drilled alone, and a rung that only looks back. */
export const NO_AYAH = ['g-01', 'g-02', 'g-03', 'g-04', 'g-05', 'g-06', 'b1-21'] as const;

export const ayahOf = (waypointId: string): AyahOf | null => AYAH_OF[waypointId] ?? null;
