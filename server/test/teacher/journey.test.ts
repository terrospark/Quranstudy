import { describe, expect, it } from 'vitest';
import {
  buildAyahSession,
  currentBeside,
  isJourneyAyah,
  journeyStates,
  journeySurahs,
  JOURNEY_SURAHS,
  JOURNEY_VERSE_KEYS,
  type FrontierAyah,
  type FrontierToken,
} from '../../src/teacher/ayahFrontier.js';

const tok = (
  location: string,
  lemma: string | null,
  gloss: string,
  extra: string[] = [],
): FrontierToken => ({
  location,
  gloss,
  lemma,
  root: null,
  wazn: null,
  pos: 'N',
  coreNodeIds: [...extra, ...(lemma ? [`l2:lemma:${lemma}`] : [])],
});

const AYAH_1: FrontierAyah = {
  verseKey: '1:1',
  chapter: 1,
  verse: 1,
  tokens: [
    tok('1:1:1', 'ٱسْم', 'In (the) name', ['l1:clitic:bi_prep']),
    tok('1:1:2', 'ٱللَّه', '(of) Allah'),
    tok('1:1:3', 'رَحْمَٰن', 'the Most Gracious'),
    tok('1:1:4', 'رَحِيم', 'the Most Merciful'),
  ],
};
const AYAH_2: FrontierAyah = {
  verseKey: '1:2',
  chapter: 1,
  verse: 2,
  tokens: [
    tok('1:2:1', 'حَمْد', 'All praises and thanks'),
    tok('1:2:2', 'ٱللَّه', '(be) to Allah'),
    tok('1:2:3', 'رَبّ', '(the) Lord'),
    tok('1:2:4', 'عَٰلَمِين', '(of) the universe'),
  ],
};
const SURAH = [AYAH_1, AYAH_2];

const session = (ayah: FrontierAyah, mastery: Record<string, number> = {}) =>
  buildAyahSession({
    verseKey: ayah.verseKey,
    ayah,
    distractorAyahs: SURAH,
    masteryByNode: new Map(Object.entries(mastery)),
    nodeMeta: new Map(),
    terminologyMode: 'intuitive',
  });

describe('Fātiḥah journey', () => {
  it('lists seven ayat in order, with the first not done as current', () => {
    expect(JOURNEY_VERSE_KEYS).toEqual(['1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7']);
    const start = journeyStates(new Set());
    expect(start.current).toBe('1:1');
    expect(start.ayahs.map((a) => a.state)).toEqual([
      'current',
      'later',
      'later',
      'later',
      'later',
      'later',
      'later',
    ]);
    const two = journeyStates(new Set(['1:1', '1:2']));
    expect(two.current).toBe('1:3');
    expect(two.ayahs.slice(0, 4).map((a) => a.state)).toEqual(['done', 'done', 'current', 'later']);
    expect(journeyStates(new Set(JOURNEY_VERSE_KEYS)).current).toBeNull();
  });

  it('teaches a lemma of the given ayah, never a clitic, and reads back that same ayah', () => {
    const s = session(AYAH_1)!;
    expect(s.target.nodeId.startsWith('l2:lemma:')).toBe(true);
    expect(s.beats.encounter.ayahs.map((a) => a.verseKey)).toEqual(['1:1']);
    expect(s.beats.unlockAyah).toEqual({ verseKey: '1:1', chapter: 1, verse: 1 });
    for (const d of s.beats.drills) {
      expect(d.verseKey).toBe('1:1');
      expect(d.distractors).toHaveLength(2);
    }
  });

  it("skips lemmas already known and picks the ayah's remaining one", () => {
    const s = session(AYAH_2, {
      'l2:lemma:حَمْد': 1,
      'l2:lemma:ٱللَّه': 1,
      'l2:lemma:رَبّ': 1,
    })!;
    expect(s.target.nodeId).toBe('l2:lemma:عَٰلَمِين');
    expect(s.beats.drills[0]!.location).toBe('1:2:4');
    expect(s.beats.unlockAyah?.verseKey).toBe('1:2');
  });

  it('returns no word to check when every lemma of the ayah is known', () => {
    const known = Object.fromEntries(AYAH_2.tokens.map((t) => [`l2:lemma:${t.lemma}`, 1]));
    expect(session(AYAH_2, known)).toBeNull();
  });
});

describe('the prayer surahs after Al-Fātiḥah', () => {
  const FATIHAH = [...JOURNEY_VERSE_KEYS];
  const at = (done: string[], chapter: number) =>
    journeySurahs(new Set(done)).find((s) => s.chapter === chapter)!;

  it('holds the seven surahs whole: thirty ayat', () => {
    expect(JOURNEY_SURAHS.map((s) => s.chapter).sort((a, b) => a - b)).toEqual([
      103, 108, 109, 110, 112, 113, 114,
    ]);
    expect(JOURNEY_SURAHS.reduce((n, s) => n + s.ayahCount, 0)).toBe(30);
  });

  it('keeps every surah closed until the last ayah of Al-Fātiḥah', () => {
    for (const s of journeySurahs(new Set(FATIHAH.slice(0, 6)))) {
      expect(s.open).toBe(false);
      expect(s.current).toBeNull();
      expect(s.ayahs.every((a) => a.state === 'later')).toBe(true);
    }
  });

  it('opens them all together, each at its first ayah', () => {
    for (const s of journeySurahs(new Set(FATIHAH))) {
      expect(s.open).toBe(true);
      expect(s.current).toBe(`${s.chapter}:1`);
    }
  });

  it('goes in order inside a surah and leaves the others where they are', () => {
    const done = [...FATIHAH, '112:1', '112:2'];
    expect(at(done, 112).ayahs.map((a) => a.state)).toEqual(['done', 'done', 'current', 'later']);
    expect(at(done, 114).current).toBe('114:1');
    expect(at([...done, '112:3', '112:4'], 112).current).toBeNull();
  });

  it('knows the next ayah beside any ayah', () => {
    expect(currentBeside(new Set(['1:1']), '1:5')).toBe('1:2');
    expect(currentBeside(new Set(['1:1']), '112:1')).toBeNull();
    expect(currentBeside(new Set([...FATIHAH, '113:1']), '113:4')).toBe('113:2');
  });

  it('has a lesson for those ayat and no others', () => {
    for (const k of ['1:1', '1:7', '103:3', '109:6', '112:4', '114:6']) {
      expect(isJourneyAyah(k), k).toBe(true);
    }
    for (const k of ['1:0', '1:8', '103:4', '111:1', '2:255', '112:01', '112', '', '112:1 ']) {
      expect(isJourneyAyah(k), k).toBe(false);
    }
  });
});
