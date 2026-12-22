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
    for (const rtl of [true, false]) {
      expect(alignFor('arabic', true, rtl).textAlign).toBe('center');
      expect(alignFor('latin', true, rtl).textAlign).toBe('center');
    }
  });

  it('leaves long text to the screen when both read the same way', () => {
    expect(alignFor('latin', false, false)).toEqual({ textAlign: 'auto', writingDirection: 'ltr' });
    expect(alignFor('arabic', false, true)).toEqual({ textAlign: 'auto', writingDirection: 'rtl' });
  });

  // iOS takes 'auto' from the screen's direction, not the text's: on an English screen long
  // Arabic sat on the left edge. 'right' is the far edge of the screen, which is where text
  // reading the other way starts (React Native swaps it to the left on a right-to-left screen).
  it('sends long text that reads the other way from the screen to its own starting edge', () => {
    expect(alignFor('arabic', false, false)).toEqual({ textAlign: 'right', writingDirection: 'rtl' });
    expect(alignFor('latin', false, true)).toEqual({ textAlign: 'right', writingDirection: 'ltr' });
  });

  it('never says left, which would put Arabic on the left of an English screen', () => {
    for (const language of ['arabic', 'latin'] as const) {
      for (const short of [true, false]) for (const rtl of [true, false]) expect(alignFor(language, short, rtl).textAlign).not.toBe('left');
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
