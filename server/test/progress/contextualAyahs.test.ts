import { describe, expect, it } from 'vitest';
import {
  selectContextualAyahs,
  type VerifiedAyahOccurrence,
} from '../../src/progress/contextualAyahs.js';

const occ = (
  chapter: number,
  verse: number,
  lemma: string,
  position = 1,
): VerifiedAyahOccurrence => ({
  verseKey: `${chapter}:${verse}`,
  lemma,
  position,
});

const opts = (over: Partial<Parameters<typeof selectContextualAyahs>[1]> = {}) => ({
  dueLemmas: new Set<string>(),
  recentLemmas: new Set<string>(),
  studiedLemmas: new Set<string>(),
  frequencyRank: (_: string) => Number.MAX_SAFE_INTEGER,
  limit: 10,
  ...over,
});

describe('selectContextualAyahs (spec §7 :361-367)', () => {
  const occurrences = [
    occ(2, 1, 'عِلْم'),
    occ(2, 1, 'قَلْب'),
    occ(2, 2, 'كِتَاب'),
    occ(3, 1, 'نُور'),
    occ(3, 1, 'عِلْم'),
    occ(4, 1, 'مَاء'),
  ];

  it('ranks due contextual reinforcement ahead of recent, several-studied and frequency', () => {
    const got = selectContextualAyahs(
      occurrences,
      opts({
        dueLemmas: new Set(['كِتَاب']),
        recentLemmas: new Set(['نُور']),
        studiedLemmas: new Set(['عِلْم', 'قَلْب', 'كِتَاب', 'نُور']),
        frequencyRank: (l) => ({ مَاء: 1, عِلْم: 2 })[l] ?? 999,
      }),
    );
    expect(got[0]).toMatchObject({ verseKey: '2:2', reason: 'due' });
    // 3:1 has a recent lemma AND two studied words -> recent tier wins.
    expect(got[1]).toMatchObject({ verseKey: '3:1', reason: 'recent' });
    // 2:1 has two studied words -> several_studied.
    expect(got[2]).toMatchObject({ verseKey: '2:1', reason: 'several_studied' });
    expect(got[3]).toMatchObject({ verseKey: '4:1', reason: 'high_frequency' });
  });

  it('uses more matched lemmas then verse order as a stable tie-break', () => {
    const got = selectContextualAyahs(
      occurrences,
      opts({
        studiedLemmas: new Set(['عِلْم', 'قَلْب', 'كِتَاب', 'نُور']),
      }),
    );
    expect(got[0]).toMatchObject({ verseKey: '2:1' }); // 2 studied lemmas
    expect(got[1]).toMatchObject({ verseKey: '3:1' });
  });

  it('never returns an ayah twice and respects the limit', () => {
    const got = selectContextualAyahs(
      occurrences,
      opts({
        studiedLemmas: new Set(['عِلْم', 'قَلْب', 'كِتَاب', 'نُور']),
        limit: 1,
      }),
    );
    expect(got).toHaveLength(1);
    expect(new Set(got.map((g) => g.verseKey)).size).toBe(1);
  });

  it('returns nothing when there are no candidate occurrences', () => {
    expect(selectContextualAyahs([], opts())).toEqual([]);
  });

  it('does not invent text — output carries only verse keys and lemmas', () => {
    const got = selectContextualAyahs(occurrences, opts({ dueLemmas: new Set(['عِلْم']) }));
    expect(got[0]).toEqual({ verseKey: '2:1', lemmas: ['عِلْم', 'قَلْب'], reason: 'due' });
  });
});
