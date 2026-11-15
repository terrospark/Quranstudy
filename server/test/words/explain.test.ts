import { describe, expect, it } from 'vitest';
import {
  buildMessages,
  checkExplanation,
  PROMPT_VERSION,
  stripArabicMarks,
  type WordFacts,
} from '../../src/words/explain.js';

const facts: WordFacts = {
  lemma: 'كِتَاب',
  root: 'كتب',
  formLabel: 'noun',
  pos: 'N',
  meanings: ['book', 'scripture'],
  rootMeanings: ['book', 'written', 'prescribed'],
  wordOccurrences: 230,
  rootOccurrences: 319,
  siblings: [
    { lemma: 'كَتَبَ', meaning: 'he wrote' },
    { lemma: 'مَكْتُوب', meaning: 'written' },
  ],
};

const ok =
  'Kitāb is a noun from the root ك ت ب, which is about writing. It means a book or a scripture. ' +
  'The same root gives كَتَبَ (he wrote) and مكتوب (written).';

describe('buildMessages', () => {
  it('sends a system prompt with the rules and only the facts as JSON', () => {
    const [system, user] = buildMessages(facts);
    expect(system!.role).toBe('system');
    expect(system!.content).toMatch(/only the facts/i);
    expect(system!.content).toMatch(/never quote/i);
    expect(system!.content).toMatch(/ruling/i);
    expect(system!.content).toMatch(/never describe god/i);
    expect(system!.content).not.toMatch(/how one or two siblings relate/i);
    expect(user!.role).toBe('user');
    expect(JSON.parse(user!.content)).toEqual(facts);
  });

  it('has a prompt version', () => {
    expect(PROMPT_VERSION).toBe(6);
  });
});

describe('checkExplanation', () => {
  it('accepts a short note using only the given Arabic forms, trimmed', () => {
    expect(checkExplanation(`  ${ok}  `, facts)).toEqual({ note: ok });
  });

  it('accepts the root written without spaces', () => {
    expect(checkExplanation(`${ok} The root كتب is common.`, facts)).toHaveProperty('note');
  });

  it('rejects Arabic it was not given, such as a quoted verse', () => {
    expect(checkExplanation(`${ok} As in ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ.`, facts)).toEqual({
      reason: 'Arabic not given: ذَٰلِكَ',
    });
  });

  it('rejects notes that are too short or too long', () => {
    expect(checkExplanation('A book.', facts)).toEqual({ reason: 'too short (7)' });
    expect(checkExplanation('word '.repeat(200), facts)).toEqual({ reason: 'too long (999)' });
  });
});

describe('checkExplanation spellings', () => {
  it('accepts a given form spelled with a madda or a plain alef for its hamza', () => {
    const amana: WordFacts = {
      ...facts,
      lemma: 'ءَامَنَ',
      root: 'امن',
      siblings: [{ lemma: 'مُؤْمِن', meaning: 'believer' }],
    };
    const note =
      'The verb آمَنَ, from the root أمن, means to believe. Its sibling مُؤْمِن means a believer.';
    expect(checkExplanation(note, amana)).toEqual({ note });
  });

  it('accepts a full alef where a given form has a dagger alef', () => {
    const amana: WordFacts = {
      ...facts,
      lemma: 'ءَامَنَ',
      root: 'امن',
      siblings: [{ lemma: 'إِيمَٰن', meaning: 'faith' }],
    };
    const note =
      'The verb آمَنَ, from the root امن, means to believe. Its sibling إِيمَان means faith.';
    expect(checkExplanation(note, amana)).toEqual({ note });
  });
});

describe('checkExplanation against slipped-in Arabic', () => {
  const cp = (...points: number[]) => String.fromCodePoint(...points);
  const rahman: WordFacts = {
    ...facts,
    lemma: 'رَحْمَٰن',
    root: 'رحم',
    siblings: [{ lemma: 'رَحِيم', meaning: 'merciful' }],
  };
  const okRahman = 'Ar-Rahman is an adjective from a root about mercy, and it means most gracious.';

  it('refuses given forms written one after another, as in a verse', () => {
    expect(
      checkExplanation(`${okRahman} It reads ٱلرَّحْمَٰنِ ٱلرَّحِيمِ together.`, rahman),
    ).toEqual({
      reason: 'Arabic words in a row: ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    });
  });

  it('still accepts the root written as spaced letters', () => {
    expect(checkExplanation(`${okRahman} The root is ر ح م.`, rahman)).toHaveProperty('note');
  });

  it('refuses hidden formatting characters that join or reorder letters', () => {
    for (const hidden of [0x200d, 0x200c, 0x202d, 0x2066, 0x061c]) {
      const text = `${ok} ${cp(0x0643, hidden, 0x062a, hidden, 0x0628)}`;
      expect(checkExplanation(text, facts)).toEqual({ reason: 'hidden formatting character' });
    }
  });

  it('checks Arabic letters outside the basic Arabic blocks', () => {
    for (const word of [cp(0x1ee18, 0x1ee0b, 0x1ee0a), cp(0x0870, 0x0889, 0x088a)]) {
      expect(checkExplanation(`${ok} ${word}`, facts)).toHaveProperty('reason');
    }
  });

  it('refuses Quranic signs on their own, but allows Arabic punctuation', () => {
    expect(checkExplanation(`${ok} ${cp(0x06dd)}`, facts)).toHaveProperty('reason');
    expect(checkExplanation(`${ok} Kitab${cp(0x061f)}`, facts)).toHaveProperty('note');
  });

  it('accepts a ta marbuta written as a ha', () => {
    const rahma: WordFacts = { ...facts, lemma: 'رَحْمَة', root: 'رحم', siblings: [] };
    expect(checkExplanation(`${okRahman} The word رحمه means mercy.`, rahma)).toHaveProperty(
      'note',
    );
  });

  it('accepts a root with a hamza written as a bare hamza letter', () => {
    const amana: WordFacts = { ...facts, lemma: 'ءَامَنَ', root: 'أمن', siblings: [] };
    expect(checkExplanation(`${okRahman} The root is ء م ن.`, amana)).toHaveProperty('note');
    expect(checkExplanation(`${okRahman} The root is ء-م-ن.`, amana)).toHaveProperty('note');
  });

  it('accepts a Persian keheh for kaf and a Farsi yeh for ya', () => {
    expect(checkExplanation(`${ok} The word کتاب is common.`, facts)).toHaveProperty('note');
    expect(checkExplanation(`${okRahman} Its sibling رحیم means merciful.`, rahman)).toHaveProperty(
      'note',
    );
  });

  it('accepts the Allah ligature for the given name', () => {
    const allah: WordFacts = { ...facts, lemma: 'ٱللَّه', root: null, siblings: [] };
    expect(
      checkExplanation(`${okRahman} The name ﷲ is written as one sign.`, allah),
    ).toHaveProperty('note');
  });

  it('accepts Arabic-Indic digits, which cannot quote a verse', () => {
    expect(checkExplanation(`${okRahman} It appears ٥٧ times, or ۵۷.`, rahman)).toHaveProperty(
      'note',
    );
  });

  it('accepts a full alef where a form ends in alef maqsura with a dagger alef', () => {
    const dhikra: WordFacts = { ...facts, lemma: 'ذِكْرَىٰ', root: 'ذكر', siblings: [] };
    expect(checkExplanation(`${okRahman} The word ذكرا means a reminder.`, dhikra)).toHaveProperty(
      'note',
    );
  });

  it('accepts a full alef for a waw with a dagger alef, and a hamza written as a mark', () => {
    const salah: WordFacts = { ...facts, lemma: 'صَلَوٰة', root: 'صلو', siblings: [] };
    expect(checkExplanation(`${okRahman} So صلاة and الصلاة.`, salah)).toHaveProperty('note');
    const amana: WordFacts = { ...facts, lemma: 'مُؤْمِن', root: 'امن', siblings: [] };
    const decomposed = cp(0x0645, 0x0648, 0x0654, 0x0645, 0x0646);
    expect(checkExplanation(`${okRahman} So ${decomposed}.`, amana)).toHaveProperty('note');
  });
});

describe('stripArabicMarks', () => {
  it('removes harakat and tatweel so forms compare equal', () => {
    expect(stripArabicMarks('كِتَاب')).toBe('كتاب');
    expect(stripArabicMarks('ذَٰلِكَ')).toBe('ذلك');
  });
});
