import { alignFor, isShortPart, isShortSource, SHORT_ARABIC, SHORT_MEANING, SHORT_SOURCE, SHORT_TRANSLIT, splitNote } from '../readingLayout';
import { HISN } from '../hisn.generated';

const of = (n: number) => 'x'.repeat(n);

describe('isShortPart', () => {
  it('centres a part up to the limits and aligns by language past any of them', () => {
    expect(isShortPart({ ar: of(SHORT_ARABIC), meaning: of(SHORT_MEANING), translit: of(SHORT_TRANSLIT) })).toBe(true);
    expect(isShortPart({ ar: of(SHORT_ARABIC + 1), meaning: '', translit: '' })).toBe(false);
    expect(isShortPart({ ar: '', meaning: of(SHORT_MEANING + 1), translit: '' })).toBe(false);
    expect(isShortPart({ ar: '', meaning: '', translit: of(SHORT_TRANSLIT + 1) })).toBe(false);
  });

  it('counts only what is shown: a hidden meaning cannot make the Arabic long', () => {
    expect(isShortPart({ ar: of(60), meaning: '', translit: '' })).toBe(true);
  });

  it('ignores the spaces around the text', () => {
    expect(isShortPart({ ar: `  ${of(SHORT_ARABIC)}  `, meaning: '', translit: '' })).toBe(true);
  });

  it('shrinks the limits as the text grows', () => {
    const shown = { ar: of(80), meaning: '', translit: '' };
    expect(isShortPart(shown, 1)).toBe(true);
    expect(isShortPart(shown, 32 / 26)).toBe(false);
    expect(isShortPart(shown, 22 / 26)).toBe(true);
  });

  it('keeps about a third of the book’s text parts centred', () => {
    const parts = HISN.flatMap((c) => c.items.flatMap((i) => i.parts)).flatMap((p) => (p.kind === 'text' ? [p] : []));
    const centred = parts.filter((p) => isShortPart({ ar: p.ar, meaning: p.en, translit: p.translit ?? '' }));
    const share = centred.length / parts.length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.45);
  });
});

describe('isShortSource', () => {
  it('centres a short reference only', () => {
    expect(isShortSource(of(SHORT_SOURCE))).toBe(true);
    expect(isShortSource(of(SHORT_SOURCE + 1))).toBe(false);
  });
});

describe('alignFor', () => {
  it('centres short text of either language', () => {
    expect(alignFor('arabic', true).textAlign).toBe('center');
    expect(alignFor('latin', true).textAlign).toBe('center');
  });

  it('puts long Arabic at the right edge and long English at the left, by writing direction', () => {
    expect(alignFor('arabic', false)).toEqual({ textAlign: 'auto', writingDirection: 'rtl' });
    expect(alignFor('latin', false)).toEqual({ textAlign: 'auto', writingDirection: 'ltr' });
  });

  it('never names a physical side, which React Native swaps under a right-to-left layout', () => {
    for (const language of ['arabic', 'latin'] as const) {
      for (const short of [true, false]) expect(['left', 'right']).not.toContain(alignFor(language, short).textAlign);
    }
  });
});

describe('splitNote', () => {
  it('splits a bracketed second line off', () => {
    expect(splitNote('Main line.\n(an aside)')).toEqual({ main: 'Main line.', note: '(an aside)' });
  });

  it('leaves a single line whole', () => {
    expect(splitNote('  Just one.  ')).toEqual({ main: 'Just one.', note: null });
    expect(splitNote('')).toEqual({ main: '', note: null });
  });

  it('joins several aside lines into one', () => {
    expect(splitNote('A\n(b\nc)')).toEqual({ main: 'A', note: '(b c)' });
  });
});
