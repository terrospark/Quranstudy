import { buildComprehensionPage } from '../comprehensionLens';
import { isPackFresh, QF_SYNC_MAX_AGE_MS } from '../offlinePack';
import { comprehensionLensBackground } from '../../reader/wordPaint';

describe('604-page Comprehension Lens & Offline Pack freshness', () => {
  it('builds a fading lens page for any Mushaf page (1..604) and counts established+mastered words', () => {
    const verses = [
      {
        id: 1,
        verseKey: '112:1',
        words: [
          { position: 1, location: '112:1:1', lineNumber: 1, charType: 'word', textUthmani: 'قُلْ', codeV2: 'g1', translation: { text: 'Say' } },
          { position: 2, location: '112:1:2', lineNumber: 1, charType: 'word', textUthmani: 'هُوَ', codeV2: 'g2', translation: { text: 'He' } },
          { position: 3, location: '112:1:3', lineNumber: 1, charType: 'word', textUthmani: 'ٱللَّهُ', codeV2: 'g3', translation: { text: 'Allah' } },
          { position: 4, location: '112:1:4', lineNumber: 1, charType: 'end', textUthmani: '١', codeV2: 'g4' },
        ],
      },
    ];

    const page = buildComprehensionPage(604, verses as never, [
      { location: '112:1:1', lemma: 'قَالَ', root: 'قول', wazn: 'فَعَلَ', clitics: [], fadingLevel: 1 },
      { location: '112:1:2', lemma: 'هُوَ', root: null, wazn: null, clitics: [], fadingLevel: 2 },
      { location: '112:1:3', lemma: 'ٱللَّه', root: 'أله', wazn: null, clitics: [], fadingLevel: 3 },
    ]);

    expect(page.pageNumber).toBe(604);
    expect(page.totalCount).toBe(3);
    expect(page.knownCount).toBe(2);
    expect(page.hasGlyphs).toBe(true);
    expect(page.lines[0]?.words.map((w) => w.fadingLevel)).toEqual([1, 2, 3, 0]);
    // Meanings are Quran Foundation's word-by-word glosses, never a stored copy.
    expect(page.lines[0]?.words.map((w) => w.gloss)).toEqual(['Say', 'He', 'Allah', null]);
  });

  it('enforces the 7-day QF Content Sync freshness window (ADR 0007)', () => {
    const now = Date.parse('2026-12-11T12:00:00Z');
    expect(isPackFresh('2026-12-10T12:00:00Z', now)).toBe(true);
    expect(isPackFresh(new Date(now - QF_SYNC_MAX_AGE_MS - 1000).toISOString(), now)).toBe(false);
    expect(isPackFresh(null, now)).toBe(false);
  });

  it('maps 4-level fading lens backgrounds cleanly (level 3 mastered is pure transparent Mushaf ink)', () => {
    expect(comprehensionLensBackground(0)).toBe('transparent');
    expect(comprehensionLensBackground(1)).toContain('rgba(');
    expect(comprehensionLensBackground(2)).toContain('rgba(');
    expect(comprehensionLensBackground(3)).toBe('transparent');
  });
});
