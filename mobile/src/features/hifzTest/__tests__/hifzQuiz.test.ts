import type { RecitePassage } from '../../recite/useRecitePassage';
import { buildQuiz, fillBlankQuestion, nextAyahQuestion, seededRandom } from '../hifzQuiz';

// Texts are deliberately Uthmani strings with marks; they must come back untouched.
const surah = [
  { verseKey: '67:1', text: 'تَبَـٰرَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ' },
  { verseKey: '67:2', text: 'ٱلَّذِى خَلَقَ ٱلْمَوْتَ وَٱلْحَيَوٰةَ' },
  { verseKey: '67:3', text: 'ٱلَّذِى خَلَقَ سَبْعَ سَمَـٰوَٰتٍ طِبَاقًا' },
  { verseKey: '67:4', text: 'ثُمَّ ٱرْجِعِ ٱلْبَصَرَ كَرَّتَيْنِ' },
  { verseKey: '67:5', text: 'وَلَقَدْ زَيَّنَّا ٱلسَّمَآءَ ٱلدُّنْيَا' },
  { verseKey: '67:6', text: 'وَلِلَّذِينَ كَفَرُوا۟ بِرَبِّهِمْ' },
];

const passageOf = (ayat: { verseKey: string; words: string[] }[]): RecitePassage => ({
  chapter: 67,
  surahName: 'Al-Mulk',
  from: Number(ayat[0].verseKey.split(':')[1]),
  to: Number(ayat[ayat.length - 1].verseKey.split(':')[1]),
  ayat: ayat.map((a) => {
    const number = Number(a.verseKey.split(':')[1]);
    return {
      verseKey: a.verseKey,
      number,
      words: a.words.map((text, i) => ({ text, key: `${a.verseKey}:${i + 1}`, audioUrl: null })),
    };
  }),
});

const passage = passageOf(
  surah.slice(0, 4).map((v) => ({ verseKey: v.verseKey, words: v.text.split(' ') })),
);

describe('seededRandom', () => {
  it('is repeatable and stays in [0, 1)', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('nextAyahQuestion', () => {
  it('the right next ayah is always among the options and answer points at it', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (let i = 0; i < surah.length - 1; i++) {
        const q = nextAyahQuestion(surah, i, seededRandom(seed))!;
        expect(q.prompt.verseKey).toBe(surah[i].verseKey);
        expect(q.options[q.answer]).toEqual(surah[i + 1]);
      }
    }
  });

  it('options are distinct and never include the prompt ayah', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = nextAyahQuestion(surah, 1, seededRandom(seed))!;
      expect(q.options.length).toBe(4);
      expect(new Set(q.options.map((o) => o.verseKey)).size).toBe(4);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(4);
      expect(q.options.map((o) => o.verseKey)).not.toContain('67:2');
    }
  });

  it('de-duplicates options with identical text', () => {
    const dup = [
      { verseKey: '1:1', text: 'p' },
      { verseKey: '1:2', text: 'right' },
      { verseKey: '1:3', text: 'x' },
      { verseKey: '1:4', text: 'x' },
      { verseKey: '1:5', text: 'right' },
    ];
    const q = nextAyahQuestion(dup, 0, seededRandom(3))!;
    expect(q.options.map((o) => o.text).sort()).toEqual(['right', 'x']);
    expect(q.options[q.answer].verseKey).toBe('1:2');
  });

  it("no next-ayah question for the surah's last ayah", () => {
    expect(nextAyahQuestion(surah, surah.length - 1, seededRandom(1))).toBeNull();
  });

  it('is null when fewer than two options remain, or the index is out of range', () => {
    const two = [
      { verseKey: '1:1', text: 'a' },
      { verseKey: '1:2', text: 'b' },
    ];
    expect(nextAyahQuestion(two, 0, seededRandom(1))).toBeNull();
    const same = [
      { verseKey: '1:1', text: 'a' },
      { verseKey: '1:2', text: 'b' },
      { verseKey: '1:3', text: 'b' },
    ];
    expect(nextAyahQuestion(same, 0, seededRandom(1))).toBeNull();
    expect(nextAyahQuestion(surah, -1, seededRandom(1))).toBeNull();
    expect(nextAyahQuestion(surah, 99, seededRandom(1))).toBeNull();
  });

  it('option texts equal the API strings', () => {
    const q = nextAyahQuestion(surah, 2, seededRandom(5))!;
    expect(q.prompt.text).toBe(surah[2].text);
    for (const o of q.options) expect(surah.find((s) => s.verseKey === o.verseKey)!.text).toBe(o.text);
  });
});

describe('fillBlankQuestion', () => {
  it('hides one word, never the first of a multi-word ayah, and answer points at the hidden word', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const q = fillBlankQuestion(passage, 0, seededRandom(seed))!;
      expect(q.verseKey).toBe('67:1');
      expect(q.words.map((w) => w.text)).toEqual(passage.ayat[0].words.map((w) => w.text));
      expect(q.blank).toBeGreaterThan(0);
      expect(q.options[q.answer]).toEqual(q.words[q.blank]);
    }
  });

  it('fill the blank never offers the answer twice', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (let i = 0; i < passage.ayat.length; i++) {
        const q = fillBlankQuestion(passage, i, seededRandom(seed))!;
        const answer = q.words[q.blank].text;
        expect(q.options.filter((o) => o.text === answer)).toHaveLength(1);
        expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
        expect(q.options.length).toBeLessThanOrEqual(4);
        expect(q.options.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('may hide the only word of a one-word ayah', () => {
    const p = passageOf([
      { verseKey: '1:1', words: ['alpha'] },
      { verseKey: '1:2', words: ['beta', 'gamma'] },
    ]);
    const q = fillBlankQuestion(p, 0, seededRandom(1))!;
    expect(q.blank).toBe(0);
    expect(q.options[q.answer].text).toBe('alpha');
  });

  it('is null when no distractor differs from the answer, or the ayah is missing', () => {
    const p = passageOf([{ verseKey: '1:1', words: ['same', 'same'] }]);
    expect(fillBlankQuestion(p, 0, seededRandom(1))).toBeNull();
    expect(fillBlankQuestion(passage, 9, seededRandom(1))).toBeNull();
    expect(fillBlankQuestion(passage, -1, seededRandom(1))).toBeNull();
  });

  it('compares distractors by exact string, with no normalisation', () => {
    const p = passageOf([
      { verseKey: '1:1', words: ['w1', 'بِسْمِ'] },
      { verseKey: '1:2', words: ['بِسْم'] },
    ]);
    const q = fillBlankQuestion(p, 0, seededRandom(1))!;
    expect(q.options.map((o) => o.text)).toContain('بِسْم');
    expect(q.options.map((o) => o.text)).toContain('بِسْمِ');
  });
});

describe('buildQuiz', () => {
  it('same seed gives the same quiz', () => {
    expect(buildQuiz('nextAyah', passage, surah, 3, seededRandom(11))).toEqual(
      buildQuiz('nextAyah', passage, surah, 3, seededRandom(11)),
    );
    expect(buildQuiz('fillBlank', passage, surah, 3, seededRandom(11))).toEqual(
      buildQuiz('fillBlank', passage, surah, 3, seededRandom(11)),
    );
  });

  it('returns at most count questions, each from a different ayah of the passage', () => {
    const quiz = buildQuiz('fillBlank', passage, surah, 3, seededRandom(2));
    expect(quiz).toHaveLength(3);
    const keys = quiz.map((q) => (q.kind === 'fillBlank' ? q.verseKey : ''));
    expect(new Set(keys).size).toBe(3);
    expect(buildQuiz('fillBlank', passage, surah, 99, seededRandom(2))).toHaveLength(passage.ayat.length);
    expect(buildQuiz('fillBlank', passage, surah, 0, seededRandom(2))).toEqual([]);
  });

  it('follows passage order, cycling from the seeded start', () => {
    const quiz = buildQuiz('fillBlank', passage, surah, 4, seededRandom(9));
    const keys = quiz.map((q) => (q as { verseKey: string }).verseKey);
    const start = passage.ayat.findIndex((a) => a.verseKey === keys[0]);
    expect(keys).toEqual(Array.from({ length: 4 }, (_, i) => passage.ayat[(start + i) % 4].verseKey));
  });

  it('skips the surah-last ayah for next-ayah and may return fewer', () => {
    const last = passageOf([{ verseKey: '67:5', words: ['x'] }, { verseKey: '67:6', words: ['y'] }]);
    for (let seed = 1; seed <= 10; seed++) {
      const quiz = buildQuiz('nextAyah', last, surah, 2, seededRandom(seed));
      expect(quiz).toHaveLength(1);
      expect(quiz[0].kind === 'nextAyah' && quiz[0].prompt.verseKey).toBe('67:5');
    }
  });

  it('next-ayah answers are always inside the passage; the last passage ayah is never a prompt', () => {
    const keys = new Set(passage.ayat.map((a) => a.verseKey));
    for (let seed = 1; seed <= 20; seed++) {
      for (const q of buildQuiz('nextAyah', passage, surah, 99, seededRandom(seed))) {
        if (q.kind !== 'nextAyah') throw new Error('kind');
        expect(keys.has(q.options[q.answer].verseKey)).toBe(true);
        expect(q.prompt.verseKey).not.toBe(passage.ayat[passage.ayat.length - 1].verseKey);
      }
    }
  });

  it('a one-ayah passage has no next-ayah question, even mid-surah', () => {
    const one = passageOf([{ verseKey: '67:2', words: ['x'] }]);
    expect(buildQuiz('nextAyah', one, surah, 5, seededRandom(1))).toEqual([]);
  });

  it('next-ayah option texts equal the API strings', () => {
    for (const q of buildQuiz('nextAyah', passage, surah, 4, seededRandom(4))) {
      if (q.kind !== 'nextAyah') throw new Error('kind');
      for (const o of q.options) expect(surah.find((s) => s.verseKey === o.verseKey)!.text).toBe(o.text);
    }
  });
});
