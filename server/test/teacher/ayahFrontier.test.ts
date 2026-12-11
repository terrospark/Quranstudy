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
        gloss: 'In the name',
        lemma: 'ٱسْم',
        root: 'سمو',
        wazn: 'فِعْل',
        pos: 'N',
        coreNodeIds: ['l1:clitic:bi_prep', 'l2:lemma:ٱسْم'],
      },
      {
        location: '1:1:2',
        gloss: 'of Allah',
        lemma: 'ٱللَّه',
        root: 'أله',
        wazn: null,
        pos: 'PN',
        coreNodeIds: ['l2:lemma:ٱللَّه'],
      },
      {
        location: '1:1:3',
        gloss: 'the Most Gracious',
        lemma: 'رَحْمَٰن',
        root: 'رحم',
        wazn: 'فَعْلَان',
        pos: 'ADJ',
        coreNodeIds: ['l1:clitic:al_det', 'l2:lemma:رَحْمَٰن'],
      },
      {
        location: '1:1:4',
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

  it('follows the Learner into their Hifz and Daily Portion surahs', () => {
    expect(resolveFocusChapters({ focusTrackType: 'hifz_current', hifzChapter: 67 })).toEqual([67]);
    expect(
      resolveFocusChapters({ focusTrackType: 'daily_portion', dailyPortionChapter: 18 }),
    ).toEqual([18]);
  });

  it('prioritizes Reader-queued words first, then true i+1 unlock nodes, then frequency', () => {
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
      example: { verseKey: '1:1', location: '1:1:4' },
    });
    expect(iPlus1).not.toHaveProperty('gloss');
  });

  it('does not let a word with no lemma (an attached pronoun) block an i+1 unlock', () => {
    const ayah: FrontierAyah = {
      verseKey: '112:1',
      chapter: 112,
      verse: 1,
      tokens: [
        {
          location: '112:1:1',
          gloss: 'Say',
          lemma: 'قَالَ',
          root: 'قول',
          wazn: null,
          pos: 'V',
          coreNodeIds: ['l2:lemma:قَالَ'],
        },
        {
          location: '112:1:2',
          gloss: 'He',
          lemma: null,
          root: null,
          wazn: null,
          pos: 'PRON',
          coreNodeIds: [],
        },
        {
          location: '112:1:3',
          gloss: 'Allah',
          lemma: 'ٱللَّه',
          root: 'أله',
          wazn: null,
          pos: 'PN',
          coreNodeIds: ['l2:lemma:ٱللَّه'],
        },
        {
          location: '112:1:4',
          gloss: '(is) One',
          lemma: 'أَحَد',
          root: 'أحد',
          wazn: null,
          pos: 'N',
          coreNodeIds: ['l2:lemma:أَحَد'],
        },
      ],
    };
    const target = selectNextFrontierTarget({
      ayahs: [ayah],
      masteryByNode: new Map([
        ['l2:lemma:قَالَ', 0.9],
        ['l2:lemma:ٱللَّه', 0.95],
      ]),
      nodeMeta: new Map(),
    });
    expect(target).toMatchObject({
      nodeId: 'l2:lemma:أَحَد',
      reason: 'i_plus_1_unlock',
      unlocksAyahs: ['112:1'],
    });
  });

  it('builds a session of Mushaf word references only, with distinct real distractors', () => {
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
      terminologyMode: 'intuitive',
    });
    expect(session.beats.encounter.ayahs).toEqual([
      { verseKey: '1:1', chapter: 1, verse: 1, highlightLocations: ['1:1:4'] },
    ]);
    const drill = session.beats.drills[0]!;
    expect(drill).toMatchObject({ verseKey: '1:1', location: '1:1:4' });
    expect(drill.distractors).toHaveLength(2);
    const picked = drill.distractors.map((d) => d.location);
    expect(new Set(picked).size).toBe(2);
    expect(picked).not.toContain('1:1:4');
    for (const loc of picked) expect(['1:1:1', '1:1:2', '1:1:3']).toContain(loc);
    // The Learner's words and meanings come from Quran Foundation; beats carry references only.
    expect(JSON.stringify(session.beats)).not.toMatch(/gloss|[\u0600-\u06FF]/u);
    expect(session.beats.unlockAyah).toEqual({ verseKey: '1:1', chapter: 1, verse: 1 });
    expect(session.beats.impact.corpusOccurrences).toBe(115);
  });

  it('drops a drill rather than offer two answers that read the same', () => {
    const sameGloss: FrontierAyah[] = [
      {
        verseKey: '9:9',
        chapter: 9,
        verse: 9,
        tokens: [
          {
            location: '9:9:1',
            gloss: 'the Lord',
            lemma: 'a',
            root: null,
            wazn: null,
            pos: 'N',
            coreNodeIds: ['l2:lemma:a'],
          },
          {
            location: '9:9:2',
            gloss: '(the) Lord',
            lemma: 'b',
            root: null,
            wazn: null,
            pos: 'N',
            coreNodeIds: ['l2:lemma:b'],
          },
          {
            location: '9:9:3',
            gloss: 'THE  lord',
            lemma: 'c',
            root: null,
            wazn: null,
            pos: 'N',
            coreNodeIds: ['l2:lemma:c'],
          },
        ],
      },
    ];
    const target = selectNextFrontierTarget({
      ayahs: sameGloss,
      masteryByNode: new Map(),
      nodeMeta: new Map(),
      queuedLemmas: ['a'],
    })!;
    const session = buildInductiveSession({
      target,
      ayahs: sameGloss,
      terminologyMode: 'intuitive',
    });
    expect(session.beats.drills).toEqual([]);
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
