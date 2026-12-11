import { describe, expect, it } from 'vitest';
import { compressDueQueue, gradeCompressedChallenge } from '../../src/teacher/compression.js';

describe('Repetition Compression', () => {
  it('bundles 3+ co-occurring due lemmas into one Ayah Comprehension Challenge when non-due context is >=80% known', () => {
    const dueItems = [
      { key: 'ٱسْم', lemma: 'ٱسْم', item_type: 'vocab_record', due_on: '2026-12-09' },
      { key: 'رَحْمَٰن', lemma: 'رَحْمَٰن', item_type: 'vocab_record', due_on: '2026-12-10' },
      { key: 'رَحِيم', lemma: 'رَحِيم', item_type: 'vocab_record', due_on: '2026-12-11' },
      { key: 'قَلْب', lemma: 'قَلْب', item_type: 'vocab_record', due_on: '2026-12-11' },
    ];
    const ayahCandidates = [
      { verseKey: '1:1', chapter: 1, verse: 1, lemmas: ['ٱسْم', 'ٱللَّه', 'رَحْمَٰن', 'رَحِيم'] },
    ];

    const res = compressDueQueue({
      dueItems,
      ayahCandidates,
      knownLemmas: new Set(['ٱللَّه']),
    });

    expect(res.compressed).toEqual([
      {
        item_type: 'compressed_ayah',
        key: 'ayah:1:1',
        verseKey: '1:1',
        chapter: 1,
        verse: 1,
        due_on: '2026-12-09',
        memberKeys: ['ٱسْم', 'رَحْمَٰن', 'رَحِيم'],
      },
    ]);
    expect(res.remaining.map((r) => r.key)).toEqual(['قَلْب']);
  });

  it('does not compress when non-due context tokens are unknown', () => {
    const dueItems = [
      { key: 'a', lemma: 'a', item_type: 'vocab_record', due_on: '2026-12-10' },
      { key: 'b', lemma: 'b', item_type: 'vocab_record', due_on: '2026-12-10' },
      { key: 'c', lemma: 'c', item_type: 'vocab_record', due_on: '2026-12-10' },
    ];
    const res = compressDueQueue({
      dueItems,
      ayahCandidates: [
        { verseKey: '2:1', chapter: 2, verse: 1, lemmas: ['a', 'b', 'c', 'x', 'y'] },
      ],
      knownLemmas: new Set(),
    });
    expect(res.compressed).toHaveLength(0);
    expect(res.remaining).toHaveLength(3);
  });

  it('grades partial misses cleanly so only missed lemmas return for isolated drills', () => {
    const out = gradeCompressedChallenge(['ٱسْم', 'رَحْمَٰن', 'رَحِيم'], ['رَحْمَٰن']);
    expect(out).toEqual({
      passedKeys: ['ٱسْم', 'رَحِيم'],
      missedKeys: ['رَحْمَٰن'],
      followUpIsolatedKeys: ['رَحْمَٰن'],
    });
  });
});
