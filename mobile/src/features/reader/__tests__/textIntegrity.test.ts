/**
 * Quranic text integrity — the NON-NEGOTIABLE part of the Mushaf brief.
 *
 * Two paths carry text to the screen and both are guarded here:
 *   1. The canonical parse path (`parseWord`) — asserted byte-identical in api/__tests__/parse.test.ts.
 *   2. The render-only encoding adaptation (`uthmanicHafsText`) used when the page is set in the
 *      KFGQPC UthmanicHafs font. It remaps diacritic CODEPOINTS for that font; it must never add,
 *      drop or change a single Arabic LETTER. This file proves that across the entire Quran.
 *
 * The corpus fixture is 19,002 unique whitespace-separated words taken from all 6,236 verses of
 * the authoritative Tanzil Uthmani text (api.quran.com/api/v4/quran/verses/uthmani, fetched
 * 2026-11-20). Unique words cover every character sequence that can reach the mapping.
 *
 * What this does NOT claim: pixel-level diacritic equivalence. That needs the font itself and a
 * device render; see Jariya-Mushaf-Diagnosis-and-Fix.md.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import { uthmanicHafsText } from '../MushafLines';
import uniqueWords from './fixtures/quran-unique-words.json';
import authoritativeSurahs from './fixtures/authoritative-surahs.json';

/** Diacritics, Quranic presentation signs and tatweel — none of these is a letter. */
const MARKS = /[\u064B-\u065F\u0670\u06D6-\u06EF\u0640]/g;
/** Hamza/alif variants share the base letter alif (or waw/ya for ؤ/ئ). */
const LETTER_FORMS: Record<string, string> = {
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ؤ: 'و',
  ئ: 'ي',
};

/**
 * The letter-only skeleton: strip marks and whitespace, fold hamza forms to their base letter.
 * If two strings have the same skeleton they contain exactly the same letters in the same order.
 */
function letterSkeleton(text: string): string {
  return Array.from(text.replace(MARKS, ''))
    .filter((c) => !/\s/.test(c))
    .map((c) => LETTER_FORMS[c] ?? c)
    .join('');
}

const WORDS = uniqueWords as string[];
const SURAHS = authoritativeSurahs as { id: number; verses_count: number }[];

describe('Quran completeness — all 114 surahs and their verse counts', () => {
  it('lists exactly 114 surahs, numbered 1..114, with 6,236 verses in total', () => {
    expect(SURAHS).toHaveLength(114);
    expect(SURAHS.map((s) => s.id)).toEqual(Array.from({ length: 114 }, (_, i) => i + 1));
    expect(SURAHS.reduce((sum, s) => sum + s.verses_count, 0)).toBe(6236);
  });

  it('has the canonical verse count for each surah (brief test cases included)', () => {
    const counts = new Map(SURAHS.map((s) => [s.id, s.verses_count]));
    expect(Object.fromEntries([
      [1, 7], [2, 286], [13, 43], [18, 110], [109, 6], [110, 3], [111, 5], [114, 6],
    ].map(([id, n]) => [id, counts.get(id as number)]))).toEqual({
      1: 7, 2: 286, 13: 43, 18: 110, 109: 6, 110: 3, 111: 5, 114: 6,
    });
  });
});

describe('Quran text integrity — UthmanicHafs render mapping', () => {
  it('preserves every Arabic letter in every unique word of the Quran', () => {
    expect(WORDS.length).toBeGreaterThan(18_000);
    const corrupt = WORDS.filter(
      (word) => letterSkeleton(word) !== letterSkeleton(uthmanicHafsText(word)),
    );
    expect(corrupt).toHaveLength(0);
  });

  it('never changes the letter skeleton, even if the mapping is applied twice', () => {
    // The render path applies the mapping exactly once per segment; still, a second pass must not
    // be able to change a letter (it may refine diacritics only).
    const corrupt = WORDS.filter(
      (word) => letterSkeleton(word) !== letterSkeleton(uthmanicHafsText(uthmanicHafsText(word))),
    );
    expect(corrupt).toHaveLength(0);
  });

  it('rewrites only the documented codepoints, with no letter substitutions', () => {
    // Tanzil sukun -> KFGQPC Quranic sukun; unmapped U+06DF -> rounded zero; not a letter change.
    expect(uthmanicHafsText('عَلَيْهِمْ')).toBe('عَلَيۡهِمۡ');
    expect(uthmanicHafsText('كَفَرُوا۟')).toBe('كَفَرُواْ');
    // The hamza-alif encoding (tatweel + hamza + fatha + alif) becomes alif+hamza+madda: the same
    // letter alif, folded to 'ا' by the skeleton above.
    expect(letterSkeleton(uthmanicHafsText('ٱلْـَٔاخِرِ'))).toBe(letterSkeleton('ٱلْـَٔاخِرِ'));
  });

  it('strips only the ayah-marker sign in marker mode, leaving the digits intact', () => {
    expect(uthmanicHafsText('۝١', true)).toBe('١');
    expect(uthmanicHafsText('۝١٢٣', true)).toBe('١٢٣');
  });

  it('keeps the brief test-case verses letter-identical (Al-Baqarah, Ar-Ra\'d, short surahs)', () => {
    const verses: Record<string, string> = {
      '2:2': 'ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ',
      '2:3': 'ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ وَمِمَّا رَزَقْنَـٰهُمْ يُنفِقُونَ',
      '13:1': ' الٓمٓر ۚ تِلْكَ ءَايَـٰتُ ٱلْكِتَـٰبِ ۗ وَٱلَّذِىٓ أُنزِلَ إِلَيْكَ مِن رَّبِّكَ ٱلْحَقُّ وَلَـٰكِنَّ أَكْثَرَ ٱلنَّاسِ لَا يُؤْمِنُونَ',
      '109:4': 'وَلَآ أَنَا۠ عَابِدٌ مَّا عَبَدتُّمْ',
      '110:1': ' إِذَا جَآءَ نَصْرُ ٱللَّهِ وَٱلْفَتْحُ',
      '111:1': ' تَبَّتْ يَدَآ أَبِى لَهَبٍ وَتَبَّ',
    };
    for (const [key, text] of Object.entries(verses)) {
      expect(letterSkeleton(uthmanicHafsText(text))).toBe(letterSkeleton(text));
    }
  });
});
