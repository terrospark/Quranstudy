import type { RecitePassage } from '../../useRecitePassage';
import { ReferenceMismatch, expectedForPassage, parseOpeners, parseSurahReference } from '../reference';
import type { SurahReference } from '../types';

// A small stand-in for surah 112's file: [mid, stop|null, start|null, joined|null] per word.
const REF_112 = JSON.stringify({
  v: 1,
  chapter: 112,
  ayat: [
    [['qul', null, null, null], ['huwa', 'huwaa', null, null], ['allahu', 'allah', 'aallahu', null], ['ahad', null, null, null]],
    [['allahu', 'allaah', null, 'joinedAllahu'], ['samad', null, 'asamad', null]],
    [['lam', null, null, 'joinedLam'], ['yalid', null, null, null]],
  ],
});

const word = (text: string, key: string) => ({ text, key, audioUrl: null });
const passage = (from: number, to: number, ayat: RecitePassage['ayat']): RecitePassage => ({
  chapter: 112,
  surahName: 'Al-Ikhlas',
  from,
  to,
  ayat,
});
const ayah = (number: number, count: number) => ({
  verseKey: `112:${number}`,
  number,
  words: Array.from({ length: count }, (_, i) => word(`w${number}.${i + 1}`, `112:${number}:${i + 1}`)),
});
const refs = (json = REF_112): ReadonlyMap<number, SurahReference> => new Map([[112, parseSurahReference(json)]]);

describe('parseSurahReference', () => {
  it('mirrors the file', () => {
    const ref = parseSurahReference(REF_112);
    expect(ref.chapter).toBe(112);
    expect(ref.ayat).toHaveLength(3);
    expect(ref.ayat[0]![1]).toEqual(['huwa', 'huwaa', null, null]);
  });

  it('rejects an unknown version', () => {
    expect(() => parseSurahReference(JSON.stringify({ v: 2, chapter: 112, ayat: [] }))).toThrow(/version/i);
    expect(() => parseOpeners(JSON.stringify({ v: 2, openers: {} }))).toThrow(/version/i);
  });
});

describe('parseOpeners', () => {
  it('reads isti’adha and basmalah', () => {
    const json = JSON.stringify({ v: 1, openers: { istiadha: ['a', 'b'], basmalah: ['c', 'd'] } });
    expect(parseOpeners(json)).toEqual({ istiadha: ['a', 'b'], basmalah: ['c', 'd'] });
  });
});

describe('expectedForPassage', () => {
  it('resolves null forms to mid', () => {
    const words = expectedForPassage(passage(1, 1, [ayah(1, 4)]), refs());
    expect(words.map((w) => w.key)).toEqual(['112:1:1', '112:1:2', '112:1:3', '112:1:4']);
    expect(words[0]).toEqual({ key: '112:1:1', mid: 'qul', stop: 'qul', start: 'qul', joined: null });
    expect(words[1]).toMatchObject({ mid: 'huwa', stop: 'huwaa', start: 'huwa' });
    expect(words[2]).toMatchObject({ mid: 'allahu', stop: 'allah', start: 'aallahu' });
  });

  it("joined only on an ayah's first word after the first ayah", () => {
    const words = expectedForPassage(passage(1, 3, [ayah(1, 4), ayah(2, 2), ayah(3, 2)]), refs());
    expect(words.map((w) => w.joined)).toEqual([null, null, null, null, 'joinedAllahu', null, 'joinedLam', null]);
  });

  it('gives the passage first word no joined form even when the reference has one', () => {
    const words = expectedForPassage(passage(2, 2, [ayah(2, 2)]), refs());
    expect(words[0]).toMatchObject({ key: '112:2:1', mid: 'allahu', joined: null });
  });

  it('indexes the reference by ayah number, not position in the passage', () => {
    const words = expectedForPassage(passage(3, 3, [ayah(3, 2)]), refs());
    expect(words.map((w) => w.mid)).toEqual(['lam', 'yalid']);
  });

  it('throws ReferenceMismatch naming the verse key', () => {
    const run = () => expectedForPassage(passage(1, 2, [ayah(1, 4), ayah(2, 3)]), refs());
    expect(run).toThrow(ReferenceMismatch);
    try {
      run();
    } catch (e) {
      expect((e as ReferenceMismatch).verseKey).toBe('112:2');
    }
  });

  it('throws ReferenceMismatch when the surah or ayah is not in the references', () => {
    expect(() => expectedForPassage(passage(1, 1, [ayah(1, 4)]), new Map())).toThrow(ReferenceMismatch);
    expect(() => expectedForPassage(passage(9, 9, [ayah(9, 1)]), refs())).toThrow(ReferenceMismatch);
  });
});
