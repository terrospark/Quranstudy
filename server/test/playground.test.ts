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
});
