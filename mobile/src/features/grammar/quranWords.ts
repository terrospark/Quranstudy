/**
 * Words the Quran uses again and again that no rung teaches (ADR 0029), one or two a rung.
 * References only, as surah:ayah:word: the word, its meaning and its voice come from Quran
 * Foundation when the page opens, and the word is drawn from the Mushaf.
 *
 * Chosen by hand from the most frequent dictionary words of the Quran, and each place checked
 * against Quran Foundation's words.
 */
export const QURAN_WORDS: Readonly<Record<string, readonly string[]>> = {
  'b1-01': ['1:2:3'],
  'b1-02': ['114:2:2'],
  'b1-03': ['99:2:2', '82:1:2'],
  'b1-04a': ['114:3:1'],
  'b1-04b': ['89:27:2', '96:2:2'],
  'b1-05': ['1:4:3', '1:2:4'],
  'b1-06': ['1:2:1'],
  'b1-07': ['79:20:2', '81:13:2'],
  'b1-08': ['102:8:4'],
  'b1-09': ['1:6:2', '78:2:3'],
  'b1-10': ['96:10:1'],
  'b1-11': ['78:10:2', '78:11:2'],
  'b1-12': ['78:29:2', '97:4:9'],
  'b1-13': ['54:33:2', '51:55:5'],
  'b1-14': ['109:1:3'],
  'b1-15': ['80:21:1'],
  'b1-16': ['103:3:5'],
  'b1-17': ['79:8:1', '98:8:9'],
  'b1-18': ['111:1:2'],
  'b1-19': ['81:19:3', '66:1:2'],
  'b1-20': ['97:4:2'],
  'b1-22': ['79:17:3', '78:21:2'],
  'b1-23': ['1:3:1', '1:3:2'],
  'b2-01': ['85:14:2'],
  'b2-02': ['78:39:3'],
  'b2-03': ['87:16:4'],
  'b2-04': ['96:2:1'],
  'b2-05': ['105:3:1'],
  'b2-06': ['110:1:2'],
  'b2-07': ['98:1:4'],
  'b2-08': ['93:7:1'],
  'b2-09': ['103:3:3'],
  'b2-10': ['99:7:2'],
  'b2-11': ['80:12:2'],
  'b2-12': ['1:5:2'],
  'b2-13': ['87:16:3'],
  'b2-14': ['1:6:1'],
  'b2-15': ['92:16:2'],
  'b2-16': ['96:12:2'],
  'b2-17': ['80:20:2'],
  'b2-18': ['88:24:3'],
  'b2-19': ['88:1:2'],
  'b2-20': ['88:12:2'],
  'b2-21': ['91:12:1'],
  'b2-22': ['94:1:4'],
  'b2-23': ['51:30:8'],
  'b2-24': ['95:6:7'],
  'b2-25': ['98:1:6'],
  'b2-26': ['87:15:1'],
  'b2-27': ['93:11:2'],
  'b2-28': ['71:16:4'],
  'b2-29': ['104:3:1'],
  'b2-30': ['78:8:2'],
  'b2-31': ['67:1:4'],
  'b3-01': ['96:11:5'],
  'b3-02': ['99:4:1'],
  'b3-03': ['73:5:4'],
  'b3-04': ['81:27:4'],
  'b3-05': ['93:4:5'],
  'b3-06': ['98:5:11'],
  'b3-07': ['85:15:1'],
  'b3-08': ['19:2:2'],
  'b3-09': ['105:1:6'],
  'b3-10': ['73:2:4'],
  'b3-11': ['104:2:3'],
  'b3-12': ['88:23:3'],
  'b3-13': ['79:40:3'],
  'b3-14': ['71:28:2'],
  'b3-15': ['111:2:6'],
  'b3-16': ['85:8:8'],
  'b3-17': ['99:5:3'],
  'b3-18': ['64:18:5'],
  'b3-19': ['53:5:2'],
  'b3-20': ['81:24:4'],
  'b3-21': ['98:8:10'],
  'b3-22': ['85:9:10'],
  'b3-23': ['81:23:4'],
  'b3-24': ['26:220:3'],
  'b3-25': ['92:5:4'],
  'b3-26': ['75:1:4'],
  'b3-27': ['56:27:2'],
  'b3-28': ['98:2:4'],
  'b3-29': ['56:60:4'],
  'b3-30': ['1:7:9'],
  'b3-31': ['62:4:2'],
  'b3-32': ['74:36:1'],
  'b3-33': ['82:19:3'],
  'b3-34': ['77:41:2'],
};

/** The places of a rung's frequent words, none for the Ground and for a rung that only looks back. */
export const quranWordsOf = (waypointId: string): readonly string[] => QURAN_WORDS[waypointId] ?? [];

/** "1:2:3" is the third word of ayah 1:2. */
export const verseKeyOf = (location: string) => location.split(':').slice(0, 2).join(':');

/** Rungs back from which words are asked again: the last one, and one from about a week of rungs ago. */
const RECALL = [1, 7] as const;
const RECALL_MAX = 3;

/** Words of earlier rungs to remember on this rung's page, the nearest first. */
export function recallOf(waypointId: string): readonly string[] {
  const rungs = Object.keys(QURAN_WORDS);
  const at = rungs.indexOf(waypointId);
  if (at < 0) return [];
  return RECALL.flatMap((back) => quranWordsOf(rungs[at - back] ?? '')).slice(0, RECALL_MAX);
}
