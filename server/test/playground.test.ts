import { describe, expect, it } from 'vitest';
import { buildPlaygroundQuestions } from '../src/grammar/playground.js';

describe('buildPlaygroundQuestions', () => {
  it('builds corpus-derived Nahw case, root, and POS questions for an ayah', () => {
    const questions = buildPlaygroundQuestions(
      [
        {
          location: '1:2:1',
          arabic: 'الْحَمْدُ',
          root: 'حمد',
          lemma: 'حَمْد',
          gloss: 'All praise',
          segments: [{ pos: 'N', features: ['NOM', 'DEF'] }],
        },
        {
          location: '1:2:3',
          arabic: 'رَبِّ',
          root: 'ربب',
          lemma: 'رَبّ',
          gloss: 'Lord',
          segments: [{ pos: 'N', features: ['GEN'] }],
        },
      ],
      1,
      2,
    );
    expect(questions.length).toBeGreaterThanOrEqual(4);
    expect(
      questions.some(
        (q) => q.prompt.includes('Nahw case') && q.options[q.answer] === 'Rafʿ (Nominative)',
      ),
    ).toBe(true);
    expect(
      questions.some((q) => q.prompt.includes('3-letter root') && q.options[q.answer] === 'ح م د'),
    ).toBe(true);
    expect(
      questions.some(
        (q) => q.prompt.includes('Nahw case') && q.options[q.answer] === 'Jarr (Genitive)',
      ),
    ).toBe(true);
  });

  it('deterministically shuffles root and POS options so the answer is not stuck at index 0', () => {
    const sampleWords = Array.from({ length: 12 }, (_, i) => ({
      location: `1:${i + 1}:1`,
      arabic: 'رَبِّ',
      root: 'ربب',
      lemma: 'رَبّ',
      gloss: 'Lord',
      segments: [{ form: 'rab~i', tag: 'N', features: ['STEM', 'POS:N', 'GEN'] }],
    }));
    const allRootAnswers: number[] = [];
    const allPosAnswers: number[] = [];
    for (const w of sampleWords) {
      const qs = buildPlaygroundQuestions([w], 1, 2);
      const again = buildPlaygroundQuestions([w], 1, 2);
      expect(qs).toEqual(again); // deterministic
      for (const q of qs) {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
        if (q.id.endsWith(':root')) {
          expect(q.options[q.answer]).toBe('ر ب ب');
          allRootAnswers.push(q.answer);
        }
        if (q.id.endsWith(':pos')) {
          expect(q.options[q.answer]).toBe('Noun');
          allPosAnswers.push(q.answer);
        }
      }
    }
    expect(new Set(allRootAnswers).size).toBeGreaterThan(1);
    expect(new Set(allPosAnswers).size).toBeGreaterThan(1);
  });
});
