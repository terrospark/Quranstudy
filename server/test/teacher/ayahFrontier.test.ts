import { describe, expect, it } from 'vitest';
import {
  buildInductiveSession,
  PRAYER_SURAH_CHAPTERS,
  resolveFocusChapters,
  selectNextFrontierTarget,
  type FrontierAyah,
  type NodeMeta,
} from '../../src/teacher/ayahFrontier.js';
import { buildSarfForge, buildWordDissector } from '../../src/teacher/sarfForge.js';

const SAMPLE_AYAHS: FrontierAyah[] = [
  {
    verseKey: '1:1',
    chapter: 1,
    verse: 1,
    tokens: [
      {
        location: '1:1:1',
        arabic: 'بِسْمِ',
        gloss: 'In the name',
        lemma: 'ٱسْم',
        root: 'سمو',
        wazn: 'فِعْل',
        pos: 'N',
        coreNodeIds: ['l1:clitic:bi_prep', 'l2:lemma:ٱسْم'],
      },
      {
        location: '1:1:2',
        arabic: 'ٱللَّهِ',
        gloss: 'of Allah',
        lemma: 'ٱللَّه',
        root: 'أله',
        wazn: null,
        pos: 'PN',
        coreNodeIds: ['l2:lemma:ٱللَّه'],
      },
      {
        location: '1:1:3',
        arabic: 'ٱلرَّحْمَـٰنِ',
        gloss: 'the Most Gracious',
        lemma: 'رَحْمَٰن',
        root: 'رحم',
        wazn: 'فَعْلَان',
        pos: 'ADJ',
        coreNodeIds: ['l1:clitic:al_det', 'l2:lemma:رَحْمَٰن'],
      },
      {
        location: '1:1:4',
        arabic: 'ٱلرَّحِيمِ',
        gloss: 'the Most Merciful',
        lemma: 'رَحِيم',
        root: 'رحم',
        wazn: 'فَعِيل',
        pos: 'ADJ',
        coreNodeIds: ['l1:clitic:al_det', 'l2:lemma:رَحِيم'],
      },
    ],
  },
];

const NODE_META = new Map<string, NodeMeta>([
  [
    'l1:clitic:bi_prep',
    {
      id: 'l1:clitic:bi_prep',
      layer: 1,
      nodeType: 'clitic',
      arabicLabel: 'بِـ',
      corpusOccurrences: 511,
    },
  ],
  [
    'l1:clitic:al_det',
    {
      id: 'l1:clitic:al_det',
      layer: 1,
      nodeType: 'clitic',
      arabicLabel: 'ٱلْـ',
      corpusOccurrences: 8200,
    },
  ],
  [
    'l2:lemma:ٱسْم',
    {
      id: 'l2:lemma:ٱسْم',
      layer: 2,
      nodeType: 'lemma',
      arabicLabel: 'ٱسْم',
      corpusOccurrences: 22,
    },
  ],
  [
    'l2:lemma:ٱللَّه',
    {
      id: 'l2:lemma:ٱللَّه',
      layer: 2,
      nodeType: 'lemma',
      arabicLabel: 'ٱللَّه',
      corpusOccurrences: 2699,
    },
  ],
  [
    'l2:lemma:رَحْمَٰن',
    {
      id: 'l2:lemma:رَحْمَٰن',
      layer: 2,
      nodeType: 'lemma',
      arabicLabel: 'رَحْمَٰن',
      corpusOccurrences: 57,
    },
  ],
  [
    'l2:lemma:رَحِيم',
    {
      id: 'l2:lemma:رَحِيم',
      layer: 2,
      nodeType: 'lemma',
      arabicLabel: 'رَحِيم',
      corpusOccurrences: 115,
    },
  ],
]);

describe('ayahFrontier & i+1 Inductive Session', () => {
  it('defaults Prayer Surahs to Al-Fatihah + Surahs 105-114', () => {
    expect(resolveFocusChapters({ focusTrackType: 'prayer_surahs' })).toEqual([
      ...PRAYER_SURAH_CHAPTERS,
    ]);
    expect(resolveFocusChapters({ focusTrackType: 'custom_surah', focusChapter: 36 })).toEqual([
      36,
    ]);
  });

  it('prioritizes Reader-queued words first, then true i+1 unlock nodes, then Layer 1 foundations', () => {
    const queued = selectNextFrontierTarget({
      ayahs: SAMPLE_AYAHS,
      masteryByNode: new Map(),
      nodeMeta: NODE_META,
      queuedLemmas: ['رَحِيم'],
    });
    expect(queued).toMatchObject({ nodeId: 'l2:lemma:رَحِيم', reason: 'queued_from_reader' });

    const iPlus1 = selectNextFrontierTarget({
      ayahs: SAMPLE_AYAHS,
      masteryByNode: new Map([
        ['l1:clitic:bi_prep', 0.9],
        ['l1:clitic:al_det', 0.9],
        ['l2:lemma:ٱسْم', 0.9],
        ['l2:lemma:ٱللَّه', 0.95],
        ['l2:lemma:رَحْمَٰن', 0.85],
      ]),
      nodeMeta: NODE_META,
    });
    expect(iPlus1).toMatchObject({
      nodeId: 'l2:lemma:رَحِيم',
      reason: 'i_plus_1_unlock',
      unlocksAyahs: ['1:1'],
      corpusOccurrences: 115,
    });

    const freshLearner = selectNextFrontierTarget({
      ayahs: SAMPLE_AYAHS,
      masteryByNode: new Map(),
      nodeMeta: NODE_META,
    });
    expect(freshLearner).toMatchObject({
      nodeId: 'l1:clitic:al_det',
      reason: 'layer1_foundation',
    });
  });

  it('builds a 4-beat inductive session with real distractors and coverage jump', () => {
    const mastery = new Map([
      ['l1:clitic:bi_prep', 0.9],
      ['l1:clitic:al_det', 0.9],
      ['l2:lemma:ٱسْم', 0.9],
      ['l2:lemma:ٱللَّه', 0.95],
      ['l2:lemma:رَحْمَٰن', 0.85],
    ]);
    const target = selectNextFrontierTarget({
      ayahs: SAMPLE_AYAHS,
      masteryByNode: mastery,
      nodeMeta: NODE_META,
    })!;
    const session = buildInductiveSession({
      target,
      ayahs: SAMPLE_AYAHS,
      masteryByNode: mastery,
      terminologyMode: 'intuitive',
    });
    expect(session.beats.encounter.ayahs[0]?.verseKey).toBe('1:1');
    expect(session.beats.drills[0]?.options[session.beats.drills[0]!.answer]).toBe(
      'the Most Merciful',
    );
    expect(session.beats.unlockAyah?.knownAfterPercent).toBeGreaterThan(
      session.beats.unlockAyah?.knownBeforePercent ?? 0,
    );
    expect(session.beats.impact.corpusOccurrences).toBe(115);
  });
});

describe('sarfForge (Zero-Synthesis Invariant)', () => {
  it('emits only corpus-attested patterns and splits clitics cleanly in Word Dissector', () => {
    const words = [
      {
        location: '2:2:1',
        verseKey: '2:2',
        arabic: 'وَيَسْتَغْفِرُونَهُۥ',
        lemma: 'ٱسْتَغْفَرَ',
        wazn: 'ٱسْتَفْعَلَ',
        verbForm: 'X',
        pos: 'V',
        formLabel: 'verb (form X)',
        gloss: 'and they seek His forgiveness',
        clitics: [
          { slot: 'prc2' as const, tag: 'wa_conj', arabic: 'وَـ' },
          { slot: 'enc0' as const, tag: '3ms_dobj', arabic: 'ـهُ' },
        ],
      },
      {
        location: '71:10:3',
        verseKey: '71:10',
        arabic: 'غَفَّارًا',
        lemma: 'غَفَّار',
        wazn: 'فَعَّال',
        verbForm: null,
        pos: 'N',
        formLabel: 'noun',
        gloss: 'Perpetual Forgiver',
        clitics: [],
      },
    ];
    const forge = buildSarfForge('غ ف ر', words);
    expect(forge.radicals).toEqual(['غ', 'ف', 'ر']);
    expect(forge.attestedPatterns).toHaveLength(2);
    // Unattested Form IV never synthesized
    expect(forge.attestedPatterns.some((p) => p.verbForm === 'IV')).toBe(false);

    const dissector = buildWordDissector({ ...words[0]!, root: 'غفر' });
    expect(dissector.slices.map((s) => `${s.kind}:${s.arabic}`)).toEqual([
      'proclitic:وَـ',
      'stem:ٱسْتَغْفَرَ',
      'enclitic:ـهُ',
    ]);
  });
});
