import { describe, expect, it } from 'vitest';
import { parseWordGrammar } from '../../src/roots/grammar.js';
import type { CorpusSegment } from '../../src/roots/corpus.js';

const seg = (features: string, tag = 'V', form = ''): CorpusSegment => ({
  form,
  tag,
  features: features.split('|'),
});
const stem = (features: string, tag = 'V') => [seg(`STEM|POS:${tag}|${features}`, tag)];

describe('parseWordGrammar', () => {
  it('describes perfect, imperfect and imperative verb stems', () => {
    expect(parseWordGrammar(stem('PERF|(II)|3MS')).line).toBe(
      'Verb · Form II · perfect · 3rd person masculine singular',
    );
    expect(parseWordGrammar(stem('IMPF|(IV)|3MP|MOOD:IND')).line).toBe(
      'Verb · Form IV · imperfect · 3rd person masculine plural · indicative',
    );
    expect(parseWordGrammar(stem('IMPV|2MS')).line).toBe(
      'Verb · imperative · 2nd person masculine singular',
    );
  });

  it('describes passive voice and moods', () => {
    expect(parseWordGrammar(stem('IMPF|PASS|3MS|MOOD:SUBJ')).line).toBe(
      'Verb · imperfect · 3rd person masculine singular · subjunctive · passive',
    );
    expect(parseWordGrammar(stem('IMPF|ACT|2FS|MOOD:JUS')).line).toContain('jussive');
  });

  it('describes nominal gender, number, case and state', () => {
    expect(parseWordGrammar(stem('M|S|GEN|INDEF', 'N')).line).toBe(
      'Noun · masculine singular · genitive · indefinite',
    );
    expect(parseWordGrammar(stem('FP|ACC|DEF', 'N')).line).toBe(
      'Noun · feminine plural · accusative · definite',
    );
  });

  it('identifies active and passive participles and verbal nouns', () => {
    expect(parseWordGrammar(stem('ACT|PCPL|(III)|M|S|NOM', 'N')).line).toContain(
      'active participle',
    );
    expect(parseWordGrammar(stem('PASS|PCPL|MS|GEN', 'N')).line).toContain('passive participle');
    expect(parseWordGrammar(stem('VN|M|NOM', 'N')).line).toContain('verbal noun');
  });

  it('labels particles and includes prefixes/suffixes from other segments', () => {
    const result = parseWordGrammar([
      seg('PREFIX|w:CONJ+', 'CONJ', 'wa'),
      seg('PREFIX|bi+', 'P', 'bi'),
      seg('STEM|POS:V|IMPF|(II)|LEM:kataba|ROOT:ktb|3MP|MOOD:IND', 'V'),
      seg('SUFFIX|PRON:3MS', 'PRON', 'hi'),
    ]);
    expect(result.pos).toBe('verb');
    expect(result.prefixes).toEqual(['wa- (and)', 'bi- (with)']);
    expect(result.suffixes).toEqual(['-hi (him)']);
    expect(result.line).toContain('indicative');
    expect(parseWordGrammar(stem('POS:P', 'P')).line).toBe('Preposition');
    expect(parseWordGrammar(stem('POS:COND', 'COND')).pos).toBe('conditional particle');
  });

  it.each([
    ['P', 'preposition'],
    ['PRON', 'pronoun'],
    ['PRO', 'prohibition particle'],
    ['AMD', 'amendment particle'],
    ['EXL', 'explanation particle'],
    ['EXP', 'exceptive particle'],
    ['IMPN', 'imperative verbal noun'],
    ['INT', 'interpretation particle'],
  ])('names the corpus tag %s as the corpus does', (tag, name) => {
    expect(parseWordGrammar(stem(`POS:${tag}`, tag)).pos).toBe(name);
  });

  it('tolerates words with multiple segments and no stem', () => {
    expect(parseWordGrammar([seg('PREFIX|wa+', 'CONJ', 'wa')]).line).toBe(
      'Conjunction · with prefix wa- (and)',
    );
  });

  it("names a verb's own subject ending apart from an object pronoun (2:3:2, 2:3:7)", () => {
    const yuminuna = [seg('STEM|POS:V|IMPF|(IV)|3MP'), seg('SUFFIX|PRON:3MP', 'PRON', 'uwna')];
    expect(parseWordGrammar(yuminuna).line).toBe(
      'Verb · Form IV · imperfect · 3rd person masculine plural · with suffix subject ending (they)',
    );
    const razaqnahum = [
      seg('STEM|POS:V|PERF|1P'),
      seg('SUFFIX|PRON:1P', 'PRON', 'naA'),
      seg('SUFFIX|PRON:3MP', 'PRON', 'hum'),
    ];
    expect(parseWordGrammar(razaqnahum).suffixes).toEqual(['subject ending (we)', '-hum (them)']);
  });

  it('marks a noun with the al- prefix as definite', () => {
    const alhamdu = [seg('PREFIX|Al+', 'DET', 'Al'), seg('STEM|POS:N|M|NOM', 'N')];
    expect(parseWordGrammar(alhamdu).state).toBe('definite');
  });
});
