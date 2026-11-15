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
    expect(PROMPT_VERSION).toBe(2);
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

describe('stripArabicMarks', () => {
  it('removes harakat and tatweel so forms compare equal', () => {
    expect(stripArabicMarks('كِتَاب')).toBe('كتاب');
    expect(stripArabicMarks('ذَٰلِكَ')).toBe('ذلك');
  });
});
