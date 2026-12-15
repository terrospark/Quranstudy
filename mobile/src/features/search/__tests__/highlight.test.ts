import { foldWord, highlightParts, markedWords, queryWords } from '../highlight';

const hits = (text: string, terms: string[]) => highlightParts(text, terms).filter((p) => p.hit).map((p) => p.text);

describe('search highlight', () => {
  it('reads the words the search service marked', () => {
    expect(markedWords('into Your <em>mercy</em>, the most <em>Merciful</em> of the <em>merciful</em>')).toEqual([
      'mercy',
      'merciful',
    ]);
  });

  it('flags whole words and keeps the text unchanged', () => {
    const text = 'Your mercy, for You are the most Merciful.';
    const parts = highlightParts(text, ['mercy', 'merciful']);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    expect(hits(text, ['mercy', 'merciful'])).toEqual(['mercy', 'Merciful']);
  });

  it('matches a typed word against longer forms but not inside a word', () => {
    expect(hits('patient patience impatient', queryWords('Patien'))).toEqual(['patient', 'patience']);
  });

  it('returns one plain run when there is nothing to find', () => {
    expect(highlightParts('some text', [])).toEqual([{ text: 'some text', hit: false }]);
  });

  it('matches Arabic whatever its marks', () => {
    const verse = String.fromCodePoint(0x0671, 0x0644, 0x0631, 0x0651, 0x064e, 0x062d, 0x0652, 0x0645, 0x064e, 0x0640, 0x0670, 0x0646, 0x0650);
    const typed = String.fromCodePoint(0x0627, 0x0644, 0x0631, 0x062d, 0x0645, 0x0646);
    expect(foldWord(verse)).toBe(typed);
    const text = `${verse} x`;
    expect(hits(text, queryWords(typed))).toEqual([verse]);
    expect(highlightParts(text, queryWords(typed)).map((p) => p.text).join('')).toBe(text);
  });
});
