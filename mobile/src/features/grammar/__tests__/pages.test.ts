import { CHAPTERS, chapterFor } from '../chapters';
import { practiceFor } from '../practice';
import { clampPage, lessonPages, meetingFor, pageId, plain, splitRuns } from '../pages';

describe('lessonPages', () => {
  it('asks about each idea straight after it, and has the Learner make something before the end', () => {
    const c = chapterFor('b1-02')!;
    const pages = lessonPages('b1-02');
    const kinds = pages.map((p) => p.kind);
    expect(kinds.join(',')).toMatch(/^cover,words,meet,teach,(drill,)+teach,(drill,)+listen,(example,)+(put,){1,2}(correct,)?(drill,)*story,quranWords,ayah,finish$/);
    expect(kinds.filter((k) => k === 'teach')).toHaveLength(c.teach.length);
    expect(kinds.filter((k) => k === 'example')).toHaveLength(c.examples.length);
    expect(kinds.filter((k) => k === 'drill')).toHaveLength(practiceFor('b1-02').length);
  });

  it('asks every question of every rung exactly once, numbered in the order it is met', () => {
    for (const c of CHAPTERS) {
      const asked = lessonPages(c.id).flatMap((p) => (p.kind === 'drill' ? [p] : []));
      expect(asked.map((p) => p.drill.id).sort()).toEqual(practiceFor(c.id).map((d) => d.id).sort());
      expect(asked.map((p) => p.n)).toEqual(asked.map((_, i) => i));
    }
  });

  it('adds the ending page only where the chapter has one, after the last idea', () => {
    const kinds = lessonPages('b1-04a').map((p) => p.kind);
    expect(kinds.indexOf('ending')).toBeGreaterThan(kinds.lastIndexOf('teach'));
    expect(kinds.indexOf('ending')).toBeLessThan(kinds.indexOf('example'));
    expect(lessonPages('b1-02').map((p) => p.kind)).not.toContain('ending');
  });

  it('shows letters after the first idea in the Ground, and never asks for a guess there', () => {
    const kinds = lessonPages('g-01').map((p) => p.kind);
    expect(kinds.slice(0, 3)).toEqual(['cover', 'teach', 'words']);
    expect(kinds).not.toContain('meet');
  });

  it('keeps the same questions on another visit, with the right answer still right', () => {
    for (const c of CHAPTERS) {
      const first = lessonPages(c.id).flatMap((p) => (p.kind === 'drill' ? [p.drill] : []));
      const again = lessonPages(c.id, 7).flatMap((p) => (p.kind === 'drill' ? [p.drill] : []));
      expect(again.map((d) => [d.id, d.options[d.answer]])).toEqual(first.map((d) => [d.id, d.options[d.answer]]));
    }
    const m = meetingFor('b1-02', 3)!;
    expect(m.options[m.answer]).toBe(chapterFor('b1-02')!.examples[0].en);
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

describe('sounds in English letters', () => {
  it('marks a sound between braces as a run of its own, without the braces', () => {
    expect(splitRuns('The stroke is the vowel {a}. So بَ is {ba}.')).toEqual([
      { text: 'The stroke is the vowel ', ar: false },
      { text: 'a', ar: false, sound: true },
      { text: '. So ', ar: false },
      { text: 'بَ', ar: true },
      { text: ' is ', ar: false },
      { text: 'ba', ar: false, sound: true },
      { text: '.', ar: false },
    ]);
    expect(plain('the vowel {a}, as in {ka-ta-ba}')).toBe('the vowel a, as in ka-ta-ba');
  });

  it('leaves no vowel or letter sound in the Ground as a bare word of the sentence', () => {
    const bare = /\b(?:vowel|long|heavy|breathy|light|doubled|single) (?:[aiuāīūsdtrkhln]|dh|th|sh)\b|\b(?!yes-or-no)[a-zāīūʿḥ]+(?:-[a-zāīūʿḥ]+){2,}\b/;
    const texts = [
      ...CHAPTERS.filter((c) => c.id.startsWith('g-')).flatMap((c) => c.teach),
      ...CHAPTERS.filter((c) => c.id.startsWith('g-')).flatMap((c) => [...c.words, ...c.examples].map((x) => x.en)),
      ...CHAPTERS.filter((c) => c.id.startsWith('g-')).flatMap((r) => practiceFor(r.id).flatMap((d) => [d.prompt, d.why])),
    ];
    expect(texts.length).toBeGreaterThan(180);
    const left = texts.filter((t) => bare.test(t.replace(/\{[^{}]+\}/g, '')));
    expect(left).toEqual([]);
    // Braces always pair, and never hold Arabic.
    for (const t of texts) expect(t.replace(/\{[a-zāīūʿḥṣḍṭẓ-]+\}/g, '')).not.toMatch(/[{}]/);
    // A word card never gives a sound and a meaning in the same plain text.
    for (const c of CHAPTERS.filter((x) => x.id.startsWith('g-'))) for (const x of [...c.words, ...c.examples]) expect(x.en).not.toMatch(/^[a-zāīūʿḥṣḍṭẓ-]+(?:[:,]|$)/);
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
    for (const c of CHAPTERS) for (const t of c.teach) expect(splitRuns(t).map((r) => r.text).join('')).toBe(plain(t));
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
