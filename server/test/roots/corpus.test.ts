import { describe, expect, it } from 'vitest';
import { bwToArabic, parseCorpus } from '../../src/roots/corpus.js';

describe('bwToArabic', () => {
  it('converts vowel marks, shadda and tanwin', () => {
    expect(bwToArabic('Hamod')).toBe('\u062D\u064E\u0645\u0652\u062F');
    expect(bwToArabic('rab~')).toBe('\u0631\u064E\u0628\u0651');
    expect(bwToArabic('kutubu')).toBe('\u0643\u064F\u062A\u064F\u0628\u064F');
    expect(bwToArabic('bi')).toBe('\u0628\u0650');
    expect(bwToArabic('FNK')).toBe('\u064B\u064C\u064D');
  });

  it('converts Buckwalter letters', () => {
    const pairs: Record<string, string> = {
      "'": 'ء',
      '>': 'أ',
      '<': 'إ',
      '&': 'ؤ',
      '}': 'ئ',
      '|': 'آ',
      '{': 'ٱ',
      '`': 'ٰ',
      '*': 'ذ',
      $: 'ش',
      v: 'ث',
      H: 'ح',
      x: 'خ',
      S: 'ص',
      D: 'ض',
      T: 'ط',
      Z: 'ظ',
      E: 'ع',
      g: 'غ',
      p: 'ة',
      Y: 'ى',
      A: 'ا',
      b: 'ب',
      t: 'ت',
      j: 'ج',
      d: 'د',
      r: 'ر',
      z: 'ز',
      s: 'س',
      f: 'ف',
      q: 'ق',
      k: 'ك',
      l: 'ل',
      m: 'م',
      n: 'ن',
      h: 'ه',
      w: 'و',
      y: 'ي',
    };
    for (const [bw, ar] of Object.entries(pairs)) expect(bwToArabic(bw)).toBe(ar);
    expect(bwToArabic('Hmd')).toBe('حمد');
    expect(bwToArabic('ktb')).toBe('كتب');
    expect(bwToArabic('>mn')).toBe('أمن');
  });
});

const HEADER = '# Quranic Arabic Corpus\nLOCATION\tFORM\tTAG\tFEATURES\n';

describe('parseCorpus', () => {
  it('groups segments into words and takes root from the stem', () => {
    const text =
      HEADER +
      '(1:2:1:1)\tAlo\tDET\tPREFIX|Al+\n' +
      '(1:2:1:2)\tHamodu\tN\tSTEM|POS:N|LEM:Hamod|ROOT:Hmd|M|NOM\n';
    expect(parseCorpus(text)).toEqual([
      {
        location: '1:2:1',
        chapter: 1,
        verse: 2,
        position: 1,
        rootBw: 'Hmd',
        lemma: 'Hamod',
        pos: 'N',
        formLabel: 'noun',
      },
    ]);
  });

  it('word without root', () => {
    const [w] = parseCorpus(HEADER + '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n');
    expect(w).toMatchObject({ location: '1:1:1', rootBw: null, lemma: null, formLabel: 'word' });
  });

  it('verb form label', () => {
    const [two, one] = parseCorpus(
      HEADER +
        '(2:3:1:1)\tyu$aj~iEu\tV\tSTEM|POS:V|IMPF|(II)|LEM:$aj~aEa|ROOT:$jE|3MS\n' +
        '(2:3:2:1)\tyaktubu\tV\tSTEM|POS:V|IMPF|LEM:kataba|ROOT:ktb|3MS\n',
    );
    expect(two!.formLabel).toBe('verb (form II)');
    expect(one!.formLabel).toBe('verb');
  });

  it('participles, adjectives, proper nouns, verbal nouns', () => {
    const label = (feat: string) =>
      parseCorpus(HEADER + `(3:1:1:1)\tx\tN\tSTEM|${feat}|LEM:l|ROOT:ktb\n`)[0]!.formLabel;
    expect(label('POS:N|ACT_PCPL')).toBe('active participle');
    expect(label('POS:N|PASS_PCPL')).toBe('passive participle');
    expect(label('POS:ADJ')).toBe('adjective');
    expect(label('POS:PN')).toBe('proper noun');
    expect(label('POS:N|VN')).toBe('verbal noun');
  });

  it('skips # comment and header lines', () => {
    expect(parseCorpus(HEADER + '# trailing comment\n')).toEqual([]);
  });

  it('keeps Quran order across words and verses', () => {
    const words = parseCorpus(
      HEADER +
        '(1:1:1:1)\tbi\tP\tPREFIX|bi+\n' +
        '(1:1:1:2)\tAsomi\tN\tSTEM|POS:N|LEM:{som|ROOT:smw|GEN\n' +
        '(1:1:2:1)\tAl~ahi\tPN\tSTEM|POS:PN|LEM:{al~ah|ROOT:Alh|GEN\n' +
        '(1:2:1:1)\tAlo\tDET\tPREFIX|Al+\n' +
        '(1:2:1:2)\tHamodu\tN\tSTEM|POS:N|LEM:Hamod|ROOT:Hmd|M|NOM\n',
    );
    expect(words.map((w) => w.location)).toEqual(['1:1:1', '1:1:2', '1:2:1']);
  });
});
