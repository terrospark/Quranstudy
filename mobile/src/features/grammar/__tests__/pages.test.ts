import { CHAPTERS, chapterFor } from '../chapters';
import { practiceFor } from '../practice';
import { clampPage, lessonPages, pageId, splitRuns } from '../pages';

describe('lessonPages', () => {
  it('turns a chapter into cover, explanation, words, listening, examples, practice, finish', () => {
    const c = chapterFor('b1-02')!;
    const pages = lessonPages('b1-02');
    const kinds = pages.map((p) => p.kind);
    expect(kinds[0]).toBe('cover');
    expect(kinds[kinds.length - 1]).toBe('finish');
    expect(kinds.filter((k) => k === 'teach')).toHaveLength(c.teach.length);
    expect(kinds.filter((k) => k === 'words')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'example')).toHaveLength(c.examples.length);
    expect(kinds.filter((k) => k === 'drill')).toHaveLength(practiceFor('b1-02').length);
    expect(kinds).not.toContain('ending');
    expect(kinds.join(',')).toMatch(/^cover,(teach,)+words,listen,(example,)+(drill,)+finish$/);
  });

  it('adds the ending page only where the chapter has one, after the explanation', () => {
    const kinds = lessonPages('b1-04a').map((p) => p.kind);
    expect(kinds.indexOf('ending')).toBe(kinds.lastIndexOf('teach') + 1);
  });

  it('gives every page of every chapter a unique id, and nothing for an unknown chapter', () => {
    for (const c of CHAPTERS) {
      const ids = lessonPages(c.id).map(pageId);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(lessonPages('nope')).toEqual([]);
  });

  it('a look-back chapter with no words or examples still has its pages', () => {
    for (const c of CHAPTERS) {
      const kinds = lessonPages(c.id).map((p) => p.kind);
      if (c.words.length === 0) expect(kinds).not.toContain('words');
      expect(kinds.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('splitRuns', () => {
  it('pulls Arabic phrases out of an explanation, losing nothing', () => {
    const text = 'هَذَا (hādhā) means “this”: هَذَا بَيْتٌ, “This is a house.” Ask مَا هَذَا؟ then';
    const runs = splitRuns(text);
    expect(runs.map((r) => r.text).join('')).toBe(text);
    expect(runs.filter((r) => r.ar).map((r) => r.text)).toEqual(['هَذَا', 'هَذَا بَيْتٌ', 'مَا هَذَا؟']);
  });

  it('keeps every chapter paragraph whole', () => {
    for (const c of CHAPTERS) for (const t of c.teach) expect(splitRuns(t).map((r) => r.text).join('')).toBe(t);
  });

  it('plain English is one run', () => {
    expect(splitRuns('Just English.')).toEqual([{ text: 'Just English.', ar: false }]);
  });
});

describe('clampPage', () => {
  it('keeps a page index inside the book', () => {
    expect(clampPage(-1, 5)).toBe(0);
    expect(clampPage(9, 5)).toBe(4);
    expect(clampPage(2, 5)).toBe(2);
  });
});
