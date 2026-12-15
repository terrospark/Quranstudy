import { describe, expect, it } from 'vitest';
import { gradeGrammarAnswer, isLearnerVisible, loadGrammarBank } from '../../src/grammar/bank.js';

const fixture = (name: string) => new URL(`./fixtures/${name}/`, import.meta.url);

const TOPIC_IDS = [
  'word-types',
  'definite-indefinite',
  'gender',
  'number',
  'cases',
  'prepositions',
  'nominal-sentence',
  'verbal-sentence',
  'idafa',
  'naat',
  'verb-tenses',
  'inna-sisters',
  'kana-sisters',
];

describe('grammar bank', () => {
  it('loads the shipped bank', () => {
    const bank = loadGrammarBank();
    expect(bank.topics.map((t) => t.id)).toEqual(TOPIC_IDS);
    expect(bank.topics.slice(0, 7).every((t) => t.level === 'beginner')).toBe(true);
    expect(bank.topics.slice(7).every((t) => t.level === 'intermediate')).toBe(true);
    for (const t of bank.topics) expect(t.examples).toHaveLength(2);
    const ids = bank.items.map((i) => i.id);
    expect(ids).toContain('cases.01');
    expect(ids).toContain('cases.02');
  });

  it('loads a fixture with all five item types', () => {
    const bank = loadGrammarBank(fixture('valid'));
    expect(bank.items.map((i) => i.type)).toEqual([
      'multiple_choice',
      'tap_word',
      'choose_ending',
      'build_sentence',
      'find_root',
    ]);
  });

  it.each([
    ['rejects duplicate item ids', 'duplicate-ids'],
    ['rejects an item whose topic does not exist', 'unknown-topic'],
    ['rejects answer index out of range', 'answer-out-of-range'],
    ['rejects options with fewer than 2 entries', 'options-too-few'],
    ['rejects options with more than 4 entries', 'options-too-many'],
    ['rejects build_sentence with fewer than 2 tokens', 'build-too-short'],
    ['rejects a Quran source outside chapter 1 and 78-114', 'quran-bad-chapter'],
    ['rejects verse < 1', 'quran-verse-zero'],
    ['rejects an item id not matching its topic prefix', 'id-prefix-mismatch'],
    ['rejects a hand-authored item with a generated q. id', 'hand-quran-id'],
    ['rejects Arabic in a mushaf item prompt', 'mushaf-arabic-prompt'],
    ['rejects Arabic in a mushaf item option', 'mushaf-arabic-option'],
    ['rejects a mushaf item that also types the ayah', 'mushaf-with-typed-arabic'],
    ['rejects a mushaf item with an invented source', 'mushaf-invented'],
    ['rejects a tap_mushaf item with an invented source', 'tap-mushaf-invented'],
    ['rejects a tap_mushaf answer past the last word', 'tap-mushaf-answer-out-of-range'],
    ['rejects Arabic in a tap_mushaf explanation', 'tap-mushaf-arabic-explanation'],
  ])('%s', (_name, dir) => {
    expect(() => loadGrammarBank(fixture(dir))).toThrow();
  });

  it('loads items asked on the Mushaf, and shows them to Learners', () => {
    const bank = loadGrammarBank(fixture('mushaf-valid'));
    expect(bank.items.map((i) => i.type)).toEqual(['multiple_choice', 'tap_mushaf']);
    expect(bank.items.every(isLearnerVisible)).toBe(true);
  });

  it('hides invented sentences and Quran items with retyped Arabic from Learners', () => {
    const items = loadGrammarBank(fixture('valid')).items;
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(isLearnerVisible(byId.get('cases.01')!)).toBe(false); // invented
    expect(isLearnerVisible(byId.get('cases.02')!)).toBe(false); // quran tap_word
  });

  it('serves no shipped Quran item with typed Arabic', () => {
    const shown = loadGrammarBank().items.filter(isLearnerVisible);
    const quran = shown.filter((i) => i.source.kind === 'quran');
    expect(quran.map((i) => i.id).sort()).toEqual([
      'cases.02',
      'cases.10',
      'naat.11',
      'nominal-sentence.06',
      'verb-tenses.11',
      'word-types.13',
    ]);
    for (const i of quran) {
      expect(i).not.toHaveProperty('arabic');
      expect(i.source).toMatchObject({ chapter: 1 });
    }
  });

  it('names the file and item id in load errors', () => {
    expect(() => loadGrammarBank(fixture('malformed'))).toThrow(
      /items\/broken\.json.*items\[1\] \(cases\.02\)/,
    );
    expect(() => loadGrammarBank(fixture('duplicate-ids'))).toThrow(
      /items\/items\.json.*cases\.01/,
    );
  });

  it('grades outcomes', () => {
    expect(gradeGrammarAnswer({ correctFirstTry: true, usedHint: false })).toBe('good');
    expect(gradeGrammarAnswer({ correctFirstTry: true, usedHint: true })).toBe('hard');
    expect(gradeGrammarAnswer({ correctFirstTry: false, usedHint: false })).toBe('again');
    expect(gradeGrammarAnswer({ correctFirstTry: false, usedHint: true })).toBe('again');
  });
});

describe('Fātiḥah item explanations (round-2 Skeptic)', () => {
  const byId = new Map(loadGrammarBank().items.map((i) => [i.id, i]));
  it('does not say na- alone means "we" on 1:5', () => {
    const e = byId.get('verb-tenses.11')!.explanation;
    expect(e).not.toMatch(/prefix na- \(we\)/);
    expect(e).toMatch(/present/);
  });
  it('calls the path in 1:6 the second object', () => {
    expect(byId.get('cases.02')!.explanation).toMatch(/second object/);
  });
});
