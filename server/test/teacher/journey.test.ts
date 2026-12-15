import { describe, expect, it } from 'vitest';
import {
  buildAyahSession,
  journeyStates,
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
