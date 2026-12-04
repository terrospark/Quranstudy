import { describe, expect, it } from 'vitest';
import {
  generateExercise,
  exerciseForStage,
  type VerifiedLemmaData,
} from '../../src/progress/exercises.js';
import { availableExercises } from '../../src/progress/learningStages.js';

const lemma = (over: Partial<VerifiedLemmaData> = {}): VerifiedLemmaData => ({
  lemma: 'عِلْم',
  arabicText: 'عِلْم',
  gloss: 'knowledge',
  root: 'علم',
  pos: 'N',
  location: '2:31:1',
  ...over,
});
const distractors = [
  lemma({ lemma: 'قَلْب', arabicText: 'قَلْب', gloss: 'heart', root: 'قلب' }),
  lemma({ lemma: 'كِتَاب', arabicText: 'كِتَاب', gloss: 'book', root: 'كتب' }),
  lemma({ lemma: 'نُور', arabicText: 'نُور', gloss: 'light', root: 'نور' }),
];
const fixed = () => 0;

describe('generateExercise (verified data only)', () => {
  it('builds meaning-recognition MCQ with the correct answer index', () => {
    const e = generateExercise(lemma(), 'arabic_to_meaning', distractors, fixed)!;
    expect(e.type).toBe('arabic_to_meaning');
    expect(e.options).toContain('knowledge');
    expect(e.options![e.answerIndex!]).toBe('knowledge');
  });

  it('returns null when same-POS distractors are unavailable (no fabrication)', () => {
    expect(generateExercise(lemma(), 'arabic_to_meaning', [], fixed)).toBeNull();
    expect(
      generateExercise(lemma({ gloss: '' }), 'arabic_to_meaning', distractors, fixed),
    ).toBeNull();
  });

  it('stubs exercises whose verified data is missing (:1409)', () => {
    expect(
      generateExercise(lemma({ root: null }), 'root_identification', distractors, fixed)!
        .rootUnavailable,
    ).toBe(true);
    expect(generateExercise(lemma(), 'listen_identify', distractors, fixed)!.audioUnavailable).toBe(
      true,
    );
    expect(generateExercise(lemma(), 'word_in_ayah', distractors, fixed)!.contextUnavailable).toBe(
      true,
    );
  });

  it('never asserts that a same root means the same thing (:1408)', () => {
    // root_identification asks for the root only; the gloss is never derived from it.
    const e = generateExercise(lemma(), 'root_identification', distractors, fixed)!;
    expect(e.answer).toBe('علم');
    expect(e.answer).not.toContain('knowledge');
  });

  it('uses a verified ayah passage only when supplied (:367)', () => {
    const withText = generateExercise(
      lemma({ ayahText: 'إِنَّ الْأَبْرَارَ لَفِي نَعِيمٍ' }),
      'word_in_ayah',
      distractors,
      fixed,
    )!;
    expect(withText.prompt).toBe('إِنَّ الْأَبْرَارَ لَفِي نَعِيمٍ');
    expect(withText.contextUnavailable).toBeUndefined();
  });
});

describe('exerciseForStage (:253-254)', () => {
  it('emits only unlocked types', () => {
    expect(availableExercises('introduced', 0)).toEqual(['arabic_to_meaning', 'meaning_to_arabic']);
    for (let i = 0; i < 5; i++) {
      expect(availableExercises('introduced', 0)).toContain(
        exerciseForStage('introduced', 0, fixed)!,
      );
    }
    expect(exerciseForStage('unseen', 0, fixed)).toBeNull();
    expect(availableExercises('learning', 2)).toHaveLength(6);
  });
});
